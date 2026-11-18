import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Sprout } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { InteractiveLoginBackground } from './InteractiveLoginBackground'
import './login.css'

export function LoginPage() {
  const { session, isLoading, signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (isLoading) {
    return <main role="status">正在校验登录状态</main>
  }

  if (session) return <Navigate to="/ops" replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      await signIn(email, password)
      navigate('/ops', { replace: true })
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '登录失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <InteractiveLoginBackground />
      <div className="login-shell">
        <header className="login-brand">
          <span aria-hidden="true" className="login-brand-mark">
            <Sprout size={21} strokeWidth={1.7} />
          </span>
          <span className="login-brand-copy">
            <strong>运城番茄</strong>
            <small>智慧农业 · 运维入口</small>
          </span>
          <span className="login-brand-divider" />
          <span className="login-brand-descriptor">设施农业监测平台</span>
        </header>

        <div className="login-content">
          <section aria-label="项目与园区" className="login-context">
            <p className="login-context-kicker">
              <span className="login-context-dot" />
              运城番茄 · 设施温室
            </p>
            <p className="login-context-title">运维工作台</p>
            <p className="login-context-description">
              山西 · 运城
              <span aria-hidden="true">/</span>
              番茄种植区
            </p>
            <div aria-label="接入技术" className="login-protocols">
              <span>ZigBee</span>
              <span>STM32</span>
              <span>MQTT</span>
            </div>
          </section>

          <form className="login-panel" onSubmit={handleSubmit}>
            <div className="login-panel-heading">
              <span aria-hidden="true" className="login-panel-icon">
                <LockKeyhole size={17} strokeWidth={1.8} />
              </span>
              <span className="login-panel-caption">身份验证</span>
            </div>
            <h1>运维登录</h1>
            <p className="login-panel-description">登录以继续访问运维空间</p>

            <div className="login-fields">
              <div className="login-field">
                <label htmlFor="operator-email">邮箱</label>
                <div className="login-input-wrap">
                  <Mail aria-hidden="true" size={17} strokeWidth={1.7} />
                  <input
                    autoComplete="username"
                    id="operator-email"
                    name="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com…"
                    required
                    spellCheck={false}
                    type="email"
                    value={email}
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="operator-password">密码</label>
                <div className="login-input-wrap">
                  <LockKeyhole aria-hidden="true" size={17} strokeWidth={1.7} />
                  <input
                    autoComplete="current-password"
                    id="operator-password"
                    name="password"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="输入登录密码…"
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                    aria-pressed={showPassword}
                    className="login-password-toggle"
                    onClick={() => setShowPassword((visible) => !visible)}
                    title={showPassword ? '隐藏密码' : '显示密码'}
                    type="button"
                  >
                    {showPassword ? (
                      <EyeOff aria-hidden="true" size={17} />
                    ) : (
                      <Eye aria-hidden="true" size={17} />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {errorMessage && (
              <p className="login-error" role="alert">
                {errorMessage}
              </p>
            )}

            <button className="login-submit" disabled={isSubmitting} type="submit">
              <span>{isSubmitting ? '正在登录' : '进入运维台'}</span>
              <ArrowRight aria-hidden="true" size={18} strokeWidth={1.8} />
            </button>

            <p className="login-panel-footer">仅限授权运维人员访问</p>
          </form>
        </div>

        <footer className="login-footer">
          <span>运城番茄智慧农业监测系统</span>
          <span>
            运维值守 <i aria-hidden="true" />
          </span>
        </footer>
      </div>
    </main>
  )
}
