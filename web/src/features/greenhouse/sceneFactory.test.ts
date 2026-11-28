import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDevice, createGreenhouse } from '../../test/factories'
import type { GreenhouseModel } from './types'
import { buildGreenhouseModelGroup, createGreenhouseScene, type SceneLayerVisibility } from './sceneFactory'

const greenhouse = createGreenhouse()
const bed = {
  id: 'zone-bed-1', greenhouse_id: greenhouse.id, code: 'BED-01', name: '栽培垄 1',
  zone_type: 'bed' as const, x_start_m: 0, y_start_m: 1.2, length_m: 80, width_m: 0.7,
  height_m: 5.3, display_order: 2, is_estimate: true, created_at: '2026-11-19T00:00:00Z',
}
const workway = {
  ...bed, id: 'zone-workway-1', code: 'WORKWAY-01', name: '垄间作业道 1',
  zone_type: 'workway' as const, y_start_m: 1.9, width_m: 0.5, display_order: 3,
}
const climateNode = createDevice({ id: 'climate-1', code: 'SIM-AIR-W', greenhouse_id: greenhouse.id })

const model: GreenhouseModel = {
  greenhouse,
  zones: [bed, workway],
  devices: [climateNode],
  sensorChannels: [],
  placements: [{
    device_id: climateNode.id,
    greenhouse_id: greenhouse.id,
    zone_id: bed.id,
    zone_code: bed.code,
    x_m: 13,
    y_m: 1.55,
    z_m: 1.8,
    height_reference: 'canopy',
    position_source: 'auto',
    placement_status: 'proposed',
    location_note: '建议点位',
    updated_at: '2026-11-19T00:00:00Z',
  }],
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('buildGreenhouseModelGroup', () => {
  it('builds the solar greenhouse structure, raised beds, workways, paired crop rows, and database device point', () => {
    const root = buildGreenhouseModelGroup(model)
    const names: string[] = []
    root.traverse((object) => names.push(object.name))

    expect(names).toEqual(expect.arrayContaining([
      'greenhouse-floor',
      'rear-wall',
      'south-roof',
      'bed-BED-01',
      'workway-WORKWAY-01',
      'tomato-row-BED-01-1',
      'tomato-row-BED-01-2',
      `device-${climateNode.id}`,
    ]))
    expect(root.getObjectByName(`device-${climateNode.id}`)?.userData).toMatchObject({
      deviceId: climateNode.id,
      placementStatus: 'proposed',
      positionSource: 'auto',
    })
  })

  it('does not render a marker for devices without a placed database position', () => {
    const unplacedDevice = createDevice({ id: 'unplaced-1', code: 'SIM-UNPLACED' })
    const root = buildGreenhouseModelGroup({
      ...model,
      devices: [...model.devices, unplacedDevice],
      placements: [...model.placements, {
        device_id: unplacedDevice.id,
        greenhouse_id: greenhouse.id,
        zone_id: null,
        zone_code: null,
        x_m: null,
        y_m: null,
        z_m: null,
        height_reference: 'bed_surface',
        position_source: 'auto',
        placement_status: 'unplaced',
        location_note: '待布点',
        updated_at: '2026-11-19T00:00:00Z',
      }],
    })

    expect(root.getObjectByName(`device-${unplacedDevice.id}`)).toBeUndefined()
  })

  it('uses distinct marker geometry and device metadata for sensors, gateways, and actuators', () => {
    const gateway = createDevice({
      id: 'gateway-1', code: 'GW-01', device_type: 'gateway', protocol: 'ethernet',
      greenhouse_id: greenhouse.id,
    })
    const actuator = createDevice({
      id: 'actuator-1', code: 'SIM-FAN-01', device_type: 'actuator',
      actuator_type: 'circulation_fan', greenhouse_id: greenhouse.id,
    })
    const root = buildGreenhouseModelGroup({
      ...model,
      devices: [...model.devices, gateway, actuator],
      placements: [...model.placements, ...[
        { device: gateway, x_m: 30, y_m: 0.6, z_m: 2 },
        { device: actuator, x_m: 50, y_m: 0.6, z_m: 2.2 },
      ].map(({ device, ...position }) => ({
        ...model.placements[0], device_id: device.id, zone_id: null, zone_code: null, ...position,
      }))],
    })
    const markerFor = (deviceId: string) => root.getObjectByName(`device-${deviceId}`)!.getObjectByName('device-marker')! as import('three').Mesh

    expect(markerFor(climateNode.id).geometry.type).toBe('OctahedronGeometry')
    expect(markerFor(gateway.id).geometry.type).toBe('BoxGeometry')
    expect(markerFor(actuator.id).geometry.type).toBe('CylinderGeometry')
    const sensorGeometry = markerFor(climateNode.id).geometry as import('three').OctahedronGeometry
    const gatewayGeometry = markerFor(gateway.id).geometry as import('three').BoxGeometry
    const actuatorGeometry = markerFor(actuator.id).geometry as import('three').CylinderGeometry
    expect(sensorGeometry.parameters.radius).toBeGreaterThanOrEqual(0.36)
    expect(gatewayGeometry.parameters.width).toBeGreaterThanOrEqual(0.44)
    expect(actuatorGeometry.parameters.radiusTop).toBeGreaterThanOrEqual(0.2)
    const sensorMaterial = markerFor(climateNode.id).material as import('three').MeshStandardMaterial
    expect(sensorMaterial.depthTest).toBe(false)
    expect(sensorMaterial.depthWrite).toBe(false)
    expect(markerFor(climateNode.id).renderOrder).toBeGreaterThan(0)
    expect(markerFor(climateNode.id).scale.x).toBeGreaterThanOrEqual(1.3)
    expect(markerFor(gateway.id).userData).toMatchObject({ deviceId: gateway.id, deviceType: 'gateway' })
    expect(markerFor(actuator.id).userData).toMatchObject({ deviceId: actuator.id, deviceType: 'actuator' })
  })

  it('applies sensor/actuator layers per device and updates selected marker scale', () => {
    const actuator = createDevice({
      id: 'actuator-1', code: 'SIM-VALVE-B01', device_type: 'actuator',
      actuator_type: 'irrigation_valve', greenhouse_id: greenhouse.id,
    })
    const layers: SceneLayerVisibility = { shell: true, cultivation: true, sensors: false, network: false, actuators: true }
    const renderer = { dispose: vi.fn(), forceContextLoss: vi.fn() }
    const controls = {
      addEventListener: vi.fn(), removeEventListener: vi.fn(), update: vi.fn(), dispose: vi.fn(),
      target: { set: vi.fn() },
    }
    const scene = createGreenhouseScene(document.createElement('canvas'), {
      ...model,
      devices: [...model.devices, actuator],
      placements: [...model.placements, {
        ...model.placements[0], device_id: actuator.id, zone_id: bed.id,
        zone_code: bed.code, x_m: 1, y_m: 1.55, z_m: 0.15,
      }],
    }, {
      createRenderer: () => ({
        domElement: document.createElement('canvas'), setClearColor: vi.fn(), setPixelRatio: vi.fn(),
        setSize: vi.fn(), render: vi.fn(), dispose: renderer.dispose,
        forceContextLoss: renderer.forceContextLoss,
      } as never),
      createControls: () => controls as never,
      pixelRatio: 1,
      visibleLayers: layers,
    })

    const markerGroup = scene.scene.getObjectByName('device-markers-group')!
    const sensorGroup = markerGroup.getObjectByName(`device-${climateNode.id}`)!
    const actuatorGroup = markerGroup.getObjectByName(`device-${actuator.id}`)!
    const sensorMarker = sensorGroup.getObjectByName('device-marker')!
    scene.setVisibleLayers(layers)
    scene.setSelectedDevice(climateNode.id)

    expect(sensorGroup.visible).toBe(false)
    expect(actuatorGroup.visible).toBe(true)
    expect(sensorMarker.scale.x).toBe(1.7)
    scene.dispose()
  })

  it('does not pick a marker after its device layer is hidden', () => {
    const canvas = document.createElement('canvas')
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 300))
    const controls = {
      addEventListener: vi.fn(), removeEventListener: vi.fn(), update: vi.fn(), dispose: vi.fn(),
      target: { set: vi.fn() },
    }
    const scene = createGreenhouseScene(canvas, model, {
      createRenderer: () => ({
        domElement: canvas, setClearColor: vi.fn(), setPixelRatio: vi.fn(), setSize: vi.fn(),
        render: vi.fn(), dispose: vi.fn(), forceContextLoss: vi.fn(),
      } as never),
      createControls: () => controls as never,
      pixelRatio: 1,
    })

    scene.scene.updateMatrixWorld(true)
    scene.camera.updateMatrixWorld()
    const marker = scene.scene.getObjectByName(`device-${climateNode.id}`)!
    const point = marker.getWorldPosition(new THREE.Vector3()).project(scene.camera)
    const clientX = (point.x + 1) * 200
    const clientY = (1 - point.y) * 150
    const allVisible: SceneLayerVisibility = { shell: true, cultivation: true, sensors: true, network: true, actuators: true }
    const sensorHidden: SceneLayerVisibility = { ...allVisible, sensors: false }

    expect(scene.pickDeviceAt(clientX, clientY)).toBe(climateNode.id)
    scene.setVisibleLayers(sensorHidden)
    expect(scene.pickDeviceAt(clientX, clientY)).toBeNull()
    scene.dispose()
  })

  it('updates simulated online/offline marker colors without rebuilding greenhouse geometry', () => {
    const renderer = {
      domElement: document.createElement('canvas'), setClearColor: vi.fn(), setPixelRatio: vi.fn(),
      setSize: vi.fn(), render: vi.fn(), dispose: vi.fn(), forceContextLoss: vi.fn(),
    }
    const controls = {
      addEventListener: vi.fn(), removeEventListener: vi.fn(), update: vi.fn(), dispose: vi.fn(),
      target: { set: vi.fn() },
    }
    const scene = createGreenhouseScene(document.createElement('canvas'), model, {
      createRenderer: () => renderer as never,
      createControls: () => controls as never,
      pixelRatio: 1,
    })
    const marker = scene.scene.getObjectByName(`device-${climateNode.id}`)!.getObjectByName('device-marker') as import('three').Mesh
    const colorBefore = (marker.material as import('three').MeshStandardMaterial).color.getHex()

    scene.updateOperationalStates([{
      device_id: climateNode.id,
      status: 'offline',
      simulated_at: '2026-11-19T07:00:00Z',
      minutes_since_seen: 60,
      source: 'simulated',
    }])

    expect((marker.material as import('three').MeshStandardMaterial).color.getHex()).toBe(colorBefore)
    expect((marker.material as import('three').MeshStandardMaterial).emissive.getHex()).toBe(0xd8705b)
    expect(scene.scene.getObjectByName(`device-${climateNode.id}`)?.getObjectByName('device-status-indicator')).toBeDefined()
    expect(renderer.dispose).not.toHaveBeenCalled()
    scene.dispose()
  })
})

describe('createGreenhouseScene', () => {
  it('renders on demand, observes the canvas size, and disposes controls and renderer on unmount', () => {
    const canvas = document.createElement('canvas')
    const observer = { observe: vi.fn(), disconnect: vi.fn() }
    const renderer = {
      domElement: canvas,
      setClearColor: vi.fn(),
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
      forceContextLoss: vi.fn(),
    }
    const controls = {
      enableDamping: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      update: vi.fn(),
      dispose: vi.fn(),
      target: { set: vi.fn() },
    }
    const cancelAnimationFrame = vi.fn()
    const requestAnimationFrame = vi.fn(() => 7)
    class MockResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        void callback
      }
      observe = observer.observe
      disconnect = observer.disconnect
    }
    const resizeObserver = vi.fn(MockResizeObserver)
    vi.stubGlobal('requestAnimationFrame', requestAnimationFrame)
    vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame)
    vi.stubGlobal('ResizeObserver', resizeObserver)

    const handle = createGreenhouseScene(canvas, model, {
      createRenderer: () => renderer as never,
      createControls: () => controls as never,
      pixelRatio: 1,
    })
    handle.dispose()

    expect(renderer.render).toHaveBeenCalled()
    expect(resizeObserver).toHaveBeenCalledExactlyOnceWith(expect.any(Function))
    expect(observer.observe).toHaveBeenCalledExactlyOnceWith(canvas.parentElement ?? canvas)
    expect(observer.disconnect).toHaveBeenCalledOnce()
    expect(controls.removeEventListener).toHaveBeenCalled()
    expect(controls.dispose).toHaveBeenCalledOnce()
    expect(renderer.dispose).toHaveBeenCalledOnce()
    expect(renderer.forceContextLoss).not.toHaveBeenCalled()
    expect(cancelAnimationFrame).toHaveBeenCalledWith(7)
  })
})
