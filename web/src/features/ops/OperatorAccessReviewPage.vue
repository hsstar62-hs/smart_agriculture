<template>
  <section aria-label="账号申请审核" class="ops-data-page account-review-page">
    <header class="account-review-intro">
      <div>
        <p class="account-review-description">
          仅显示邮箱已验证且尚未取得运维权限的申请。批准后开通所选岗位，归属顶部当前温室。
        </p>
      </div>
      <div aria-label="待审核申请数量" class="account-review-summary">
        <strong>{{ pendingCount }}</strong>
        <span>项待审核</span>
      </div>
    </header>

    <div aria-label="申请状态筛选" class="account-review-tabs" role="group">
      <button
        :aria-label="`待审核 ${pendingCount} 项`"
        :aria-pressed="selectedStatus === 'pending'"
        :class="{ 'is-active': selectedStatus === 'pending' }"
        type="button"
        @click="selectedStatus = 'pending'"
      >
        待审核 <span>{{ pendingCount }}</span>
      </button>
      <button
        :aria-label="`已拒绝 ${rejectedCount} 项`"
        :aria-pressed="selectedStatus === 'rejected'"
        :class="{ 'is-active': selectedStatus === 'rejected' }"
        type="button"
        @click="selectedStatus = 'rejected'"
      >
        已拒绝 <span>{{ rejectedCount }}</span>
      </button>
    </div>

    <p v-if="successMessage" class="account-review-feedback is-success" role="status">
      {{ successMessage }}
    </p>
    <p v-if="actionError" class="account-review-feedback is-error" role="alert">
      {{ actionError }}
    </p>

    <AsyncState v-if="isLoading" kind="loading" message="正在加载账号申请" />
    <div v-else-if="loadError" class="account-review-load-error" role="alert">
      <span>{{ loadError }}</span>
      <button
        aria-label="重试加载审核列表"
        class="account-review-button is-secondary"
        type="button"
        @click="loadApplications"
      >
        重试
      </button>
    </div>
    <div v-else-if="visibleApplications.length === 0" class="account-review-empty" role="status">
      <strong>{{ selectedStatus === 'pending' ? '当前没有待审核申请' : '当前没有已拒绝申请' }}</strong>
      <span>{{ selectedStatus === 'pending' ? '新申请会在邮箱验证后显示在这里。' : '被拒绝的申请会保留在这里，管理员可重新开放。' }}</span>
    </div>
    <template v-else>
      <div
        class="account-review-table-wrap"
      >
        <table :aria-label="selectedStatus === 'pending' ? '待审核申请列表' : '已拒绝申请列表'">
          <thead>
            <tr>
              <th scope="col">申请邮箱</th>
              <th scope="col">注册时间</th>
              <th scope="col">状态</th>
              <th scope="col">审核操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="application in visibleApplications" :key="application.userId">
              <td class="account-review-email">{{ application.email }}<div v-if="workspace"><p>{{ person(application.userId)?.name || '未填姓名' }}　申请 {{ jobNames[applicants.find(j=>j===person(application.userId)?.requested) ?? 'viewer'] }}</p>
                  <p>{{ person(application.userId)?.site }} {{ person(application.userId)?.note }}</p>
                  <label v-if="application.status==='pending'">核准岗位
                    <select v-model="choices[application.userId]" class="job-select">
                      <option disabled value="viewer">请选择岗位</option>
                      <option v-for="j in applicants" :key="j" :value="j">{{ jobNames[j] }}</option>
                    </select>
                  </label></div></td>
              <td>{{ formatDate(application.createdAt) }}</td>
              <td>
                <span :class="['account-review-status', `is-${application.status}`]">
                  {{ application.status === 'pending' ? '待审核' : '已拒绝' }}
                </span>
                <time
                  v-if="application.reviewedAt"
                  class="account-review-reviewed-at"
                  :datetime="application.reviewedAt"
                >
                  审核于 {{ formatDate(application.reviewedAt) }}
                </time>
              </td>
              <td>
                <div class="account-review-actions">
                  <template v-if="application.status === 'pending'">
                    <button
                      :aria-label="`批准并开通运维：${application.email}`"
                      class="account-review-button is-primary"
                      :disabled="isSubmitting !== null"
                      type="button"
                      @click="review(application, 'approved')"
                    >
                      {{ isSubmitting === application.userId ? '处理中…' : '批准并开通' }}
                    </button>
                    <button
                      :aria-label="`拒绝申请：${application.email}`"
                      class="account-review-button is-danger"
                      :disabled="isSubmitting !== null"
                      type="button"
                      @click="review(application, 'rejected')"
                    >
                      拒绝申请
                    </button>
                  </template>
                  <button
                    v-else
                    :aria-label="`重新开放申请：${application.email}`"
                    class="account-review-button is-secondary"
                    :disabled="isSubmitting !== null"
                    type="button"
                    @click="review(application, 'reopen')"
                  >
                    {{ isSubmitting === application.userId ? '处理中…' : '重新开放申请' }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul
        :aria-label="selectedStatus === 'pending' ? '待审核申请列表' : '已拒绝申请列表'"
        class="account-review-mobile-list"
      >
        <li v-for="application in visibleApplications" :key="application.userId">
          <div class="account-review-mobile-heading">
            <strong>{{ application.email }}</strong>
            <span :class="['account-review-status', `is-${application.status}`]">
              {{ application.status === 'pending' ? '待审核' : '已拒绝' }}
            </span>
          </div>
          <div v-if="workspace"><p>{{ person(application.userId)?.name || '未填姓名' }}　申请 {{ jobNames[applicants.find(j=>j===person(application.userId)?.requested) ?? 'viewer'] }}</p>
                  <p>{{ person(application.userId)?.site }} {{ person(application.userId)?.note }}</p>
                  <label v-if="application.status==='pending'">核准岗位
                    <select v-model="choices[application.userId]" class="job-select">
                      <option disabled value="viewer">请选择岗位</option>
                      <option v-for="j in applicants" :key="j" :value="j">{{ jobNames[j] }}</option>
                    </select>
                  </label></div><p>注册时间：{{ formatDate(application.createdAt) }}</p>
          <p v-if="application.reviewedAt">审核时间：{{ formatDate(application.reviewedAt) }}</p>
          <div class="account-review-actions">
            <template v-if="application.status === 'pending'">
              <button
                :aria-label="`批准并开通运维：${application.email}`"
                class="account-review-button is-primary"
                :disabled="isSubmitting !== null"
                type="button"
                @click="review(application, 'approved')"
              >
                {{ isSubmitting === application.userId ? '处理中…' : '批准并开通' }}
              </button>
              <button
                :aria-label="`拒绝申请：${application.email}`"
                class="account-review-button is-danger"
                :disabled="isSubmitting !== null"
                type="button"
                @click="review(application, 'rejected')"
              >
                拒绝申请
              </button>
            </template>
            <button
              v-else
              :aria-label="`重新开放申请：${application.email}`"
              class="account-review-button is-secondary"
              :disabled="isSubmitting !== null"
              type="button"
              @click="review(application, 'reopen')"
            >
              {{ isSubmitting === application.userId ? '处理中…' : '重新开放申请' }}
            </button>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AsyncState from '@/components/AsyncState.vue'
import {
  operatorAccessReviewService,
  type OperatorApplication,
  type OperatorReviewDecision,
} from './operatorAccessReviewService'
import './operator-access-review.css'

import { inject } from 'vue'
import { opsWorkspaceKey } from './opsVueKeys'
import { roster, assign, type Member, type Job, applicants, jobNames } from './jobs'
const workspace=inject(opsWorkspaceKey,null)
const members=ref<Member[]>([])
const choices=ref<Record<string,Job>>({})
function person(id:string){return members.value.find(x=>x.id===id)}
const applications = ref<OperatorApplication[]>([])
const selectedStatus = ref<'pending' | 'rejected'>('pending')
const isLoading = ref(true)
const isSubmitting = ref<string | null>(null)
const loadError = ref('')
const actionError = ref('')
const successMessage = ref('')
let isLoadingRequest = false

const pendingCount = computed(() => applications.value.filter(({ status }) => status === 'pending').length)
const rejectedCount = computed(() => applications.value.filter(({ status }) => status === 'rejected').length)
const visibleApplications = computed(() =>
  applications.value.filter(({ status }) => status === selectedStatus.value),
)

onMounted(() => void loadApplications())

async function loadApplications() {
  if (isLoadingRequest) return
  isLoadingRequest = true
  isLoading.value = true
  loadError.value = ''
  try {
    applications.value = await operatorAccessReviewService.list()
    if(workspace) {
      members.value=await roster()
      for(const member of members.value){
        choices.value[member.id]=applicants.find(j=>j===member.requested)??'viewer'
      }
    }
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '审核列表暂不可用，请稍后重试。'
  } finally {
    isLoadingRequest = false
    isLoading.value = false
  }
}

async function review(application: OperatorApplication, decision: OperatorReviewDecision) {
  if (isSubmitting.value) return
  isSubmitting.value = application.userId
  actionError.value = ''
  successMessage.value = ''
  try {
    if(decision==='approved' && workspace){
      const chosen=choices.value[application.userId]
      if(!chosen || chosen==='viewer' || !workspace.greenhouseId.value)throw new Error('请确认岗位和温室')
      await assign(application.userId,chosen,workspace.greenhouseId.value)
    } else await operatorAccessReviewService.review(application.userId, decision)
    successMessage.value = decision === 'approved'
      ? `已批准 ${application.email}，运维权限已开通。`
      : decision === 'rejected'
        ? `已拒绝 ${application.email} 的申请；账号和邮箱验证记录均已保留。`
        : `已重新开放 ${application.email} 的申请。`
    await loadApplications()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '审核操作失败，请重试。'
  } finally {
    isSubmitting.value = null
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(value))
}
</script>
