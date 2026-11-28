import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Device } from '../dashboard/types'
import type { GreenhouseModel, SimulatedDeviceState } from './types'

export type SceneLayerVisibility = {
  shell: boolean
  cultivation: boolean
  sensors: boolean
  network: boolean
  actuators: boolean
}

export type GreenhouseSceneOptions = {
  createRenderer?: (canvas: HTMLCanvasElement) => THREE.WebGLRenderer
  createControls?: (camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) => OrbitControls
  pixelRatio?: number
  reducedDetail?: boolean
  visibleLayers?: SceneLayerVisibility
  simulatedDeviceStates?: SimulatedDeviceState[]
}

export type GreenhouseSceneHandle = {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  controls: OrbitControls
  updateModel: (model: GreenhouseModel) => void
  updateOperationalStates: (states: SimulatedDeviceState[]) => void
  setVisibleLayers: (layers: SceneLayerVisibility) => void
  setSelectedDevice: (deviceId: string | null) => void
  pickDeviceAt: (clientX: number, clientY: number) => string | null
  dispose: () => void
}

const colors = {
  background: 0x18231d,
  shell: 0xcbd2c8,
  bed: 0x718d4f,
  foliage: 0x3f7048,
  foliageHighlight: 0x76955d,
  soil: 0x58473a,
  aisle: 0x8e9a88,
  reserve: 0x637d62,
  sensor: 0x63b5c5,
  gateway: 0x8fb5ca,
  actuator: 0xd8a352,
  offline: 0xd8705b,
  guide: 0x627168,
} as const

const defaultLayers: SceneLayerVisibility = {
  shell: true,
  cultivation: true,
  sensors: true,
  network: true,
  actuators: true,
}

function isVisibleInHierarchy(object: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false
  }
  return true
}

function layoutOffset(model: GreenhouseModel): number {
  return (model.greenhouse.total_span_m - model.greenhouse.usable_width_m) / 2
}

function positionCamera(camera: THREE.PerspectiveCamera, model: GreenhouseModel): THREE.Vector3 {
  const target = new THREE.Vector3(
    model.greenhouse.length_m / 2,
    model.greenhouse.ridge_height_m * 0.48,
    model.greenhouse.total_span_m / 2,
  )
  const radius = Math.hypot(
    model.greenhouse.length_m,
    model.greenhouse.total_span_m,
    model.greenhouse.ridge_height_m,
  ) / 2
  const distance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.85
  const direction = new THREE.Vector3(0.62, 0.67, 0.42).normalize()
  camera.position.copy(target).addScaledVector(direction, distance)
  return target
}

function releaseObjectResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      geometries.add(object.geometry)
      const meshMaterials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of meshMaterials) materials.add(material)
    }
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
}

function disposeGroup(group: THREE.Group | undefined): void {
  if (!group) return
  group.parent?.remove(group)
  releaseObjectResources(group)
}

function makeRoofGeometry(model: GreenhouseModel, offset: number, detail: boolean): THREE.BufferGeometry {
  const { greenhouse } = model
  const lengthSegments = detail ? 28 : 12
  const widthSegments = detail ? 48 : 24
  const usable = greenhouse.usable_width_m
  const ridgePosition = usable * 0.42
  const crossSection = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, greenhouse.rear_wall_height_m, offset),
    new THREE.Vector3(0, greenhouse.rear_wall_height_m + (greenhouse.ridge_height_m - greenhouse.rear_wall_height_m) * 0.62, offset + ridgePosition * 0.55),
    new THREE.Vector3(0, greenhouse.ridge_height_m, offset + ridgePosition),
    new THREE.Vector3(0, greenhouse.ridge_height_m * 0.74, offset + usable * 0.72),
    new THREE.Vector3(0, greenhouse.front_eave_height_m, offset + usable),
  ], false, 'catmullrom', 0.14)
  const ring = crossSection.getPoints(widthSegments)
  const positions = new Float32Array((lengthSegments + 1) * (widthSegments + 1) * 3)
  const uvs = new Float32Array((lengthSegments + 1) * (widthSegments + 1) * 2)
  const indices: number[] = []

  for (let xIndex = 0; xIndex <= lengthSegments; xIndex += 1) {
    const x = greenhouse.length_m * xIndex / lengthSegments
    for (let widthIndex = 0; widthIndex <= widthSegments; widthIndex += 1) {
      const cross = ring[widthIndex]
      const vertex = xIndex * (widthSegments + 1) + widthIndex
      positions[vertex * 3] = x
      positions[vertex * 3 + 1] = Math.max(0, cross.y)
      positions[vertex * 3 + 2] = cross.z
      uvs[vertex * 2] = xIndex / lengthSegments
      uvs[vertex * 2 + 1] = widthIndex / widthSegments
      if (xIndex < lengthSegments && widthIndex < widthSegments) {
        const nextRow = vertex + widthSegments + 1
        indices.push(vertex, nextRow, vertex + 1, vertex + 1, nextRow, nextRow + 1)
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function makeCropRow(
  geometry: GreenhouseModel['greenhouse'],
  bed: GreenhouseModel['zones'][number],
  rowIndex: number,
  offset: number,
  reducedDetail: boolean,
): THREE.InstancedMesh {
  const plantSpacing = geometry.plant_spacing_m
  const count = Math.max(1, Math.floor((bed.length_m - plantSpacing) / plantSpacing))
  const plantHeight = Math.max(0.35, geometry.crop_canopy_height_m - geometry.bed_height_m)
  const plantGeometry = new THREE.ConeGeometry(0.14, plantHeight, reducedDetail ? 4 : 6, 1)
  const plantMaterial = new THREE.MeshStandardMaterial({
    color: rowIndex % 2 === 0 ? colors.foliage : colors.foliageHighlight,
    roughness: 0.92,
  })
  const plants = new THREE.InstancedMesh(plantGeometry, plantMaterial, count)
  plants.name = `tomato-row-${bed.code}-${rowIndex + 1}`
  plants.userData = { zoneCode: bed.code, rowNumber: rowIndex + 1 }

  const rowCount = geometry.plant_rows_per_bed
  const spread = (rowCount - 1) * geometry.plant_row_spacing_m
  const rowY = bed.y_start_m + bed.width_m / 2 - spread / 2 + rowIndex * geometry.plant_row_spacing_m
  const matrix = new THREE.Matrix4()
  const plant = new THREE.Object3D()
  for (let index = 0; index < count; index += 1) {
    plant.position.set(
      bed.x_start_m + plantSpacing / 2 + index * plantSpacing,
      geometry.bed_height_m + plantHeight / 2,
      offset + rowY,
    )
    plant.scale.set(0.8, 1, 0.8)
    plant.updateMatrix()
    matrix.copy(plant.matrix)
    plants.setMatrixAt(index, matrix)
  }
  plants.instanceMatrix.needsUpdate = true
  plants.computeBoundingSphere()
  return plants
}

function addBedSurface(group: THREE.Group, model: GreenhouseModel, bed: GreenhouseModel['zones'][number], offset: number) {
  const bedMesh = new THREE.Mesh(
    new THREE.BoxGeometry(bed.length_m, model.greenhouse.bed_height_m, bed.width_m),
    new THREE.MeshStandardMaterial({ color: colors.bed, roughness: 0.96 }),
  )
  bedMesh.name = `bed-${bed.code}`
  bedMesh.position.set(
    bed.x_start_m + bed.length_m / 2,
    model.greenhouse.bed_height_m / 2,
    offset + bed.y_start_m + bed.width_m / 2,
  )
  group.add(bedMesh)
}

function addAisle(group: THREE.Group, zone: GreenhouseModel['zones'][number], offset: number) {
  const material = new THREE.MeshStandardMaterial({ color: colors.aisle, roughness: 0.98 })
  const aisle = new THREE.Mesh(new THREE.PlaneGeometry(zone.length_m, zone.width_m), material)
  aisle.rotation.x = -Math.PI / 2
  aisle.position.set(zone.x_start_m + zone.length_m / 2, 0.008, offset + zone.y_start_m + zone.width_m / 2)
  aisle.name = `${zone.zone_type === 'rear_aisle' ? 'rear-aisle' : 'workway'}-${zone.code}`
  group.add(aisle)
}

function addVentReserve(group: THREE.Group, zone: GreenhouseModel['zones'][number], offset: number) {
  const reserve = new THREE.Mesh(
    new THREE.PlaneGeometry(zone.length_m, zone.width_m),
    new THREE.MeshStandardMaterial({ color: colors.reserve, roughness: 1, side: THREE.DoubleSide }),
  )
  reserve.rotation.x = -Math.PI / 2
  reserve.position.set(zone.x_start_m + zone.length_m / 2, 0.01, offset + zone.y_start_m + zone.width_m / 2)
  reserve.name = 'front-vent-reserve'
  group.add(reserve)
}

function deviceColor(device: Device): number {
  return device.device_type === 'actuator'
    ? colors.actuator
    : device.device_type === 'gateway'
      ? colors.gateway
      : colors.sensor
}

function deviceMaterial(device: Device, states: Map<string, SimulatedDeviceState>): THREE.MeshStandardMaterial {
  const color = deviceColor(device)
  const offline = states.get(device.id)?.status === 'offline'
  return new THREE.MeshStandardMaterial({
    color,
    emissive: offline ? colors.offline : color,
    emissiveIntensity: offline ? 0.58 : 0.28,
    roughness: 0.42,
    depthTest: false,
    depthWrite: false,
  })
}

function createDeviceMarker(device: Device, states: Map<string, SimulatedDeviceState>): THREE.Mesh {
  const geometry = device.device_type === 'gateway'
    ? new THREE.BoxGeometry(0.48, 0.38, 0.34)
    : device.device_type === 'actuator'
      ? new THREE.CylinderGeometry(0.22, 0.25, 0.36, 8)
      : new THREE.OctahedronGeometry(0.38, 0)
  const marker = new THREE.Mesh(geometry, deviceMaterial(device, states))
  marker.name = 'device-marker'
  marker.userData = { deviceId: device.id, deviceType: device.device_type }
  marker.renderOrder = 2
  marker.scale.setScalar(1.35)
  return marker
}

function addDeviceMarkers(
  group: THREE.Group,
  model: GreenhouseModel,
  states: Map<string, SimulatedDeviceState>,
) {
  const deviceById = new Map(model.devices.map((device) => [device.id, device]))
  const offset = layoutOffset(model)
  for (const placement of model.placements) {
    if (placement.placement_status === 'unplaced' || placement.x_m === null
      || placement.y_m === null || placement.z_m === null) continue
    const device = deviceById.get(placement.device_id)
    if (!device) continue
    const markerGroup = new THREE.Group()
    markerGroup.name = `device-${device.id}`
    markerGroup.userData = {
      deviceId: device.id,
      deviceCode: device.code,
      deviceType: device.device_type,
      actuatorType: device.actuator_type,
      placementStatus: placement.placement_status,
      positionSource: placement.position_source,
      zoneCode: placement.zone_code,
      locationNote: placement.location_note,
    }
    markerGroup.position.set(placement.x_m, placement.z_m, offset + placement.y_m)

    const marker = createDeviceMarker(device, states)
    markerGroup.add(marker)

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.26, 6),
      new THREE.MeshStandardMaterial({ color: colors.shell, roughness: 0.8, depthTest: false, depthWrite: false }),
    )
    stem.name = 'device-marker-stem'
    stem.position.y = -0.19
    stem.renderOrder = 1
    markerGroup.add(stem)

    const status = states.get(device.id)?.status
    if (status === 'offline') {
      const statusIndicator = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 6),
        new THREE.MeshBasicMaterial({ color: colors.offline, depthTest: false, depthWrite: false }),
      )
      statusIndicator.name = 'device-status-indicator'
      statusIndicator.position.set(0.28, 0.2, 0.16)
      statusIndicator.userData.deviceId = device.id
      statusIndicator.renderOrder = 3
      markerGroup.add(statusIndicator)
    }
    group.add(markerGroup)
  }
}

function makeShell(model: GreenhouseModel, reducedDetail: boolean): THREE.Group {
  const group = new THREE.Group()
  group.name = 'greenhouse-shell-group'
  const { greenhouse } = model
  const offset = layoutOffset(model)

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(greenhouse.length_m, greenhouse.total_span_m),
    new THREE.MeshStandardMaterial({ color: 0x26352c, roughness: 1, side: THREE.DoubleSide }),
  )
  floor.name = 'greenhouse-floor'
  floor.rotation.x = -Math.PI / 2
  floor.position.set(greenhouse.length_m / 2, -0.02, greenhouse.total_span_m / 2)
  group.add(floor)

  const rearWall = new THREE.Mesh(
    new THREE.BoxGeometry(greenhouse.length_m, greenhouse.rear_wall_height_m, 0.18),
    new THREE.MeshStandardMaterial({ color: colors.shell, roughness: 0.88 }),
  )
  rearWall.name = 'rear-wall'
  rearWall.position.set(greenhouse.length_m / 2, greenhouse.rear_wall_height_m / 2, offset - 0.07)
  group.add(rearWall)

  const roof = new THREE.Mesh(
    makeRoofGeometry(model, offset, !reducedDetail),
    new THREE.MeshPhysicalMaterial({
      color: colors.shell,
      roughness: 0.25,
      metalness: 0.04,
      transmission: 0.1,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  roof.name = 'south-roof'
  roof.castShadow = false
  group.add(roof)

  const ribXs = reducedDetail ? [0, greenhouse.length_m / 2, greenhouse.length_m] : Array.from({ length: 9 }, (_, index) => greenhouse.length_m * index / 8)
  const ribPoints = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, greenhouse.rear_wall_height_m, offset),
    new THREE.Vector3(0, greenhouse.rear_wall_height_m + (greenhouse.ridge_height_m - greenhouse.rear_wall_height_m) * 0.62, offset + greenhouse.usable_width_m * 0.23),
    new THREE.Vector3(0, greenhouse.ridge_height_m, offset + greenhouse.usable_width_m * 0.42),
    new THREE.Vector3(0, greenhouse.ridge_height_m * 0.74, offset + greenhouse.usable_width_m * 0.72),
    new THREE.Vector3(0, greenhouse.front_eave_height_m, offset + greenhouse.usable_width_m),
  ], false, 'catmullrom', 0.14)
  const ribMaterial = new THREE.MeshStandardMaterial({ color: colors.shell, roughness: 0.75, metalness: 0.06 })
  for (let index = 0; index < ribXs.length; index += 1) {
    const x = ribXs[index]
    const curve = new THREE.CatmullRomCurve3(ribPoints.getPoints(24).map((point) => new THREE.Vector3(x, point.y, point.z)))
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.035, 5, false), ribMaterial.clone())
    rib.name = `roof-rib-${index + 1}`
    group.add(rib)
  }
  return group
}

function makeCultivation(model: GreenhouseModel, reducedDetail: boolean): THREE.Group {
  const group = new THREE.Group()
  group.name = 'cultivation-group'
  const offset = layoutOffset(model)
  for (const zone of model.zones) {
    if (zone.zone_type === 'bed') {
      addBedSurface(group, model, zone, offset)
      for (let row = 0; row < model.greenhouse.plant_rows_per_bed; row += 1) {
        group.add(makeCropRow(model.greenhouse, zone, row, offset, reducedDetail))
      }
    } else if (zone.zone_type === 'workway' || zone.zone_type === 'rear_aisle') {
      addAisle(group, zone, offset)
    } else if (zone.zone_type === 'vent_reserve') {
      addVentReserve(group, zone, offset)
    }
  }
  const rearGuide = new THREE.Mesh(
    new THREE.BoxGeometry(model.greenhouse.length_m, 0.018, 0.025),
    new THREE.MeshStandardMaterial({ color: colors.guide, roughness: 1 }),
  )
  rearGuide.name = 'rear-wall-foot-guide'
  rearGuide.position.set(model.greenhouse.length_m / 2, 0.01, offset)
  group.add(rearGuide)
  return group
}

function buildMarkerGroup(model: GreenhouseModel, states: Map<string, SimulatedDeviceState>): THREE.Group {
  const group = new THREE.Group()
  group.name = 'device-markers-group'
  addDeviceMarkers(group, model, states)
  return group
}

export function buildGreenhouseModelGroup(
  model: GreenhouseModel,
  options: { reducedDetail?: boolean; simulatedDeviceStates?: SimulatedDeviceState[] } = {},
): THREE.Group {
  const root = new THREE.Group()
  root.name = 'greenhouse-model'
  const states = new Map((options.simulatedDeviceStates ?? []).map((state) => [state.device_id, state]))
  root.add(makeShell(model, options.reducedDetail ?? false))
  root.add(makeCultivation(model, options.reducedDetail ?? false))
  root.add(buildMarkerGroup(model, states))
  return root
}

export function createGreenhouseScene(
  canvas: HTMLCanvasElement,
  model: GreenhouseModel,
  options: GreenhouseSceneOptions = {},
): GreenhouseSceneHandle {
  const renderer = options.createRenderer?.(canvas)
    ?? new THREE.WebGLRenderer({ canvas, antialias: !options.reducedDetail, alpha: false })
  const pixelRatio = options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, options.reducedDetail ? 1 : 1.5)
  renderer.setPixelRatio(pixelRatio)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  renderer.setClearColor(colors.background, 1)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(colors.background)
  scene.fog = new THREE.Fog(colors.background, model.greenhouse.length_m * 1.15, model.greenhouse.length_m * 2.4)

  const aspect = Math.max(0.1, canvas.clientWidth / Math.max(1, canvas.clientHeight))
  const camera = new THREE.PerspectiveCamera(36, aspect, 0.1, model.greenhouse.length_m * 4)
  const initialTarget = positionCamera(camera, model)

  const ambient = new THREE.HemisphereLight(0xf4f3e8, 0x32473a, 2.2)
  ambient.position.set(0, model.greenhouse.ridge_height_m * 2, 0)
  const keyLight = new THREE.DirectionalLight(0xfff6dd, 2.4)
  keyLight.position.set(-model.greenhouse.length_m * 0.2, model.greenhouse.ridge_height_m * 3, model.greenhouse.usable_width_m * 1.8)
  keyLight.castShadow = false
  scene.add(ambient, keyLight)

  const controls = options.createControls?.(camera, canvas) ?? new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.minDistance = Math.max(2, model.greenhouse.length_m * 0.16)
  controls.maxDistance = model.greenhouse.length_m * 3
  controls.maxPolarAngle = Math.PI * 0.485
  controls.target.set(initialTarget.x, initialTarget.y, initialTarget.z)
  controls.update()

  let currentModel = model
  let currentStates = options.simulatedDeviceStates ?? []
  let currentLayers = { ...defaultLayers, ...options.visibleLayers }
  let selectedDeviceId: string | null = null
  let frameId: number | null = null
  let disposed = false
  let shellGroup: THREE.Group | undefined
  let cultivationGroup: THREE.Group | undefined
  let markersGroup: THREE.Group | undefined
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const markerMeshes: THREE.Object3D[] = []
  const deviceGroups = new Map<string, THREE.Group>()

  const applyMarkerLayers = () => {
    if (!markersGroup) return
    markersGroup.visible = currentLayers.sensors || currentLayers.network || currentLayers.actuators
    for (const marker of markersGroup.children) {
      marker.visible = marker.userData.deviceType === 'actuator'
        ? currentLayers.actuators
        : marker.userData.deviceType === 'gateway'
          ? currentLayers.network
          : currentLayers.sensors
    }
  }

  const frameCamera = (nextModel: GreenhouseModel) => {
    const target = positionCamera(camera, nextModel)
    controls.target.set(target.x, target.y, target.z)
    controls.minDistance = Math.max(2, nextModel.greenhouse.length_m * 0.16)
    controls.maxDistance = nextModel.greenhouse.length_m * 3
    controls.update()
  }

  const addModelGroups = () => {
    shellGroup = makeShell(currentModel, options.reducedDetail ?? false)
    cultivationGroup = makeCultivation(currentModel, options.reducedDetail ?? false)
    markersGroup = buildMarkerGroup(currentModel, new Map(currentStates.map((state) => [state.device_id, state])))
    shellGroup.visible = currentLayers.shell
    cultivationGroup.visible = currentLayers.cultivation
    scene.add(shellGroup, cultivationGroup, markersGroup)
    applyMarkerLayers()
    markerMeshes.length = 0
    deviceGroups.clear()
    markersGroup.traverse((object) => {
      if (object.name === 'device-marker') markerMeshes.push(object)
      if (object instanceof THREE.Group && object.name.startsWith('device-') && object.userData.deviceId) {
        deviceGroups.set(object.userData.deviceId, object)
      }
    })
  }

  addModelGroups()
  const resize = () => {
    const target = canvas.parentElement ?? canvas
    const rect = target.getBoundingClientRect()
    const width = Math.max(1, rect.width || target.clientWidth || canvas.width)
    const height = Math.max(1, rect.height || target.clientHeight || canvas.height)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }

  const renderFrame = () => {
    frameId = null
    if (disposed) return
    resize()
    controls.update()
    renderer.render(scene, camera)
  }

  const requestRender = () => {
    if (disposed || frameId !== null) return
    frameId = requestAnimationFrame(renderFrame)
  }

  controls.addEventListener('change', requestRender)
  const resizeObserver = typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(requestRender)
  resizeObserver?.observe(canvas.parentElement ?? canvas)
  if (!resizeObserver) window.addEventListener('resize', requestRender, { passive: true })
  resize()
  controls.update()
  renderer.render(scene, camera)
  requestRender()

  const setSelectedDevice = (deviceId: string | null) => {
    selectedDeviceId = deviceId
    for (const marker of markerMeshes) {
      const selected = marker.userData.deviceId === selectedDeviceId
      marker.scale.setScalar(selected ? 1.7 : 1.35)
    }
    requestRender()
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    updateModel(nextModel) {
      disposeGroup(shellGroup)
      disposeGroup(cultivationGroup)
      disposeGroup(markersGroup)
      currentModel = nextModel
      addModelGroups()
      frameCamera(nextModel)
      camera.far = nextModel.greenhouse.length_m * 4
      camera.updateProjectionMatrix()
      requestRender()
    },
    updateOperationalStates(states) {
      currentStates = states
      const stateById = new Map(states.map((state) => [state.device_id, state]))
      const deviceById = new Map(currentModel.devices.map((device) => [device.id, device]))
      for (const [deviceId, group] of deviceGroups) {
        const device = deviceById.get(deviceId)
        const marker = group.getObjectByName('device-marker')
        if (!device || !(marker instanceof THREE.Mesh)) continue
        const material = marker.material as THREE.MeshStandardMaterial
        const offline = stateById.get(deviceId)?.status === 'offline'
        const color = new THREE.Color(deviceColor(device))
        material.color.copy(color)
        material.emissive.setHex(offline ? colors.offline : deviceColor(device))
        material.emissiveIntensity = offline ? 0.58 : 0.14
        let statusIndicator = group.getObjectByName('device-status-indicator')
        if (offline && !statusIndicator) {
          statusIndicator = new THREE.Mesh(
            new THREE.SphereGeometry(0.09, 8, 6),
            new THREE.MeshBasicMaterial({ color: colors.offline, depthTest: false, depthWrite: false }),
          )
          statusIndicator.name = 'device-status-indicator'
          statusIndicator.position.set(0.28, 0.2, 0.16)
          statusIndicator.userData.deviceId = deviceId
          statusIndicator.renderOrder = 3
          group.add(statusIndicator)
        } else if (!offline && statusIndicator) {
          statusIndicator.parent?.remove(statusIndicator)
          releaseObjectResources(statusIndicator)
        }
      }
      requestRender()
    },
    setVisibleLayers(layers) {
      currentLayers = { ...layers }
      if (shellGroup) shellGroup.visible = layers.shell
      if (cultivationGroup) cultivationGroup.visible = layers.cultivation
      applyMarkerLayers()
      requestRender()
    },
    setSelectedDevice,
    pickDeviceAt(clientX, clientY) {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObjects(markerMeshes.filter(isVisibleInHierarchy), false)[0]?.object
      return typeof hit?.userData.deviceId === 'string' ? hit.userData.deviceId : null
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (frameId !== null) cancelAnimationFrame(frameId)
      resizeObserver?.disconnect()
      if (!resizeObserver) window.removeEventListener('resize', requestRender)
      controls.removeEventListener('change', requestRender)
      controls.dispose()
      disposeGroup(shellGroup)
      disposeGroup(cultivationGroup)
      disposeGroup(markersGroup)
      renderer.dispose()
    },
  }
}
