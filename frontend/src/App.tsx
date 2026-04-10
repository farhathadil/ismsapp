import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { format, formatDistanceToNowStrict, isPast } from 'date-fns'
import { AlertCircle, BarChart3, CheckCircle2, Clock3, Download, FileBadge2, FileSearch, LayoutDashboard, Loader2, LogOut, MessageSquare, ShieldCheck, UploadCloud } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'

type UserRole = 'Admin' | 'IS Officer' | 'Team Member' | 'Auditor'
type TaskStatus = 'Not Started' | 'In Progress' | 'Done' | 'Overdue'

type User = {
  id: string
  username: string
  fullName: string
  email: string
  role: UserRole
  mustChangePassword: boolean
}

type TaskListItem = {
  id: string
  policyArea: string
  policyAreaName: string
  phase: string
  activity: string
  status: TaskStatus
  frequency: string
  targetDate: string | null
  remarks: string
  responsibleUserId: string | null
  responsibleName: string | null
  evidenceCount: number
}

type TaskDetail = TaskListItem & {
  evidenceExpected: string[]
  comments: Array<{ id: string; body: string; createdAt: string; authorName: string }>
  evidence: Array<{
    id: string
    fileName: string
    fileType: string
    fileSize: number
    description: string
    expectedItem: string
    version: number
    approvalStatus: 'Pending' | 'Approved' | 'Rejected'
    approvalComment: string
    uploadDate: string
    uploadedByName: string
    approvedByName: string | null
  }>
  history: Array<{
    id: string
    action: string
    oldValue: Record<string, unknown> | null
    newValue: Record<string, unknown> | null
    timestamp: string
    userName: string | null
  }>
}

type PolicyAreaSummary = {
  code: string
  name: string
  total: number
  done: number
  in_progress: number
  overdue: number
  completion: string | number
}

type Notification = {
  id: string
  title: string
  message: string
  createdAt: string
}

const api = axios.create({ baseURL: '/api' })
const statusOptions: TaskStatus[] = ['Not Started', 'In Progress', 'Done', 'Overdue']

function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('isms_access_token'))
  const [refreshToken, setRefreshToken] = useState<string | null>(() => localStorage.getItem('isms_refresh_token'))
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem('isms_user')
    return stored ? JSON.parse(stored) as User : null
  })
  const [loading, setLoading] = useState(Boolean(token))

  useEffect(() => {
    if (token) {
      api.defaults.headers.common.Authorization = `Bearer ${token}`
      localStorage.setItem('isms_access_token', token)
    } else {
      delete api.defaults.headers.common.Authorization
      localStorage.removeItem('isms_access_token')
    }
  }, [token])

  useEffect(() => {
    if (refreshToken) {
      localStorage.setItem('isms_refresh_token', refreshToken)
    } else {
      localStorage.removeItem('isms_refresh_token')
    }
  }, [refreshToken])

  useEffect(() => {
    if (user) {
      localStorage.setItem('isms_user', JSON.stringify(user))
    } else {
      localStorage.removeItem('isms_user')
    }
  }, [user])

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }

    api.get<{ user: User }>('/auth/me')
      .then((response) => setUser(response.data.user))
      .catch(async () => {
        if (!refreshToken) {
          setToken(null)
          setUser(null)
          return
        }

        try {
          const refreshed = await api.post<{ accessToken: string; refreshToken: string; user: User }>('/auth/refresh', { refreshToken })
          setToken(refreshed.data.accessToken)
          setRefreshToken(refreshed.data.refreshToken)
          setUser(refreshed.data.user)
        } catch {
          setToken(null)
          setRefreshToken(null)
          setUser(null)
        }
      })
      .finally(() => setLoading(false))
  }, [token, refreshToken])

  if (loading) {
    return <FullscreenMessage label="Loading ISMS tracker" />
  }

  if (!token || !user) {
    return (
      <LoginPage
        onAuthenticated={(payload) => {
          setToken(payload.accessToken)
          setRefreshToken(payload.refreshToken)
          setUser(payload.user)
        }}
      />
    )
  }

  return (
    <AuthenticatedApp
      user={user}
      onPasswordChanged={(nextUser) => setUser(nextUser)}
      onSignOut={() => {
        setToken(null)
        setRefreshToken(null)
        setUser(null)
      }}
    />
  )
}

function AuthenticatedApp({
  user,
  onPasswordChanged,
  onSignOut,
}: {
  user: User
  onPasswordChanged: (user: User) => void
  onSignOut: () => void
}) {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [passwordForm, setPasswordForm] = useState({ currentPassword: 'ISMSteam2026!', newPassword: '' })
  const [passwordError, setPasswordError] = useState('')
  const location = useLocation()

  useEffect(() => {
    api.get<Notification[]>('/notifications').then((response) => setNotifications(response.data)).catch(() => setNotifications([]))
  }, [location.pathname])

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/tasks', label: 'Task List', icon: ShieldCheck },
    { to: '/evidence', label: 'Evidence Explorer', icon: FileSearch },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ]

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(10,107,91,0.14),_transparent_32%),linear-gradient(180deg,#f8f7f2_0%,#efe7d4_100%)] text-slate-800">
      <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-[#133c36]/95 text-stone-50 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 lg:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-emerald-200">IACL IT Governance Section</p>
              <h1 className="font-serif text-3xl tracking-tight text-stone-50">ISMS Implementation Tracker</h1>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div className="rounded-full border border-stone-200/15 bg-stone-100/10 px-4 py-2">
                <span className="font-semibold">{user.fullName}</span> · {user.role}
              </div>
              <div className="rounded-full border border-stone-200/15 bg-stone-100/10 px-4 py-2">
                {notifications.length} notifications
              </div>
              <button
                className="inline-flex items-center gap-2 rounded-full bg-stone-50 px-4 py-2 font-semibold text-[#133c36] transition hover:bg-stone-200"
                onClick={onSignOut}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </div>
          <nav className="flex flex-wrap gap-2">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    isActive ? 'bg-stone-50 text-[#133c36]' : 'bg-stone-100/10 text-stone-100 hover:bg-stone-100/20'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {user.mustChangePassword && (
        <div className="border-b border-amber-300 bg-amber-100/95">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
            <div>
              <p className="font-semibold text-amber-950">Password change required before normal use.</p>
              <p className="text-sm text-amber-900">All seeded accounts start with `ISMSteam2026!` and must be rotated on first login.</p>
            </div>
            <form
              className="flex flex-col gap-2 lg:flex-row"
              onSubmit={async (event) => {
                event.preventDefault()
                setPasswordError('')
                try {
                  await api.post('/auth/change-password', passwordForm)
                  onPasswordChanged({ ...user, mustChangePassword: false })
                  setPasswordForm({ currentPassword: '', newPassword: '' })
                } catch (error) {
                  setPasswordError(axios.isAxiosError(error) ? error.response?.data?.message ?? 'Could not update password.' : 'Could not update password.')
                }
              }}
            >
              <input
                className="rounded-full border border-amber-300 bg-white px-4 py-2 text-sm text-slate-900"
                type="password"
                value={passwordForm.currentPassword}
                onChange={(event) => setPasswordForm((current) => ({ ...current, currentPassword: event.target.value }))}
                placeholder="Current password"
              />
              <input
                className="rounded-full border border-amber-300 bg-white px-4 py-2 text-sm text-slate-900"
                type="password"
                minLength={12}
                value={passwordForm.newPassword}
                onChange={(event) => setPasswordForm((current) => ({ ...current, newPassword: event.target.value }))}
                placeholder="New password"
              />
              <button className="rounded-full bg-amber-900 px-4 py-2 text-sm font-semibold text-white" type="submit">
                Update password
              </button>
              {passwordError ? <p className="text-sm text-red-700">{passwordError}</p> : null}
            </form>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 lg:px-6">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage user={user} />} />
          <Route path="/tasks" element={<TasksPage user={user} />} />
          <Route path="/tasks/:taskId" element={<TaskDetailPage user={user} />} />
          <Route path="/evidence" element={<EvidencePage />} />
          <Route path="/reports" element={<ReportsPage />} />
        </Routes>
      </main>
    </div>
  )
}

function LoginPage({ onAuthenticated }: { onAuthenticated: (payload: { accessToken: string; refreshToken: string; user: User }) => void }) {
  const [form, setForm] = useState({ username: 'admin', password: 'ISMSteam2026!' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  return (
    <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(135deg,#102d2a_0%,#20564b_48%,#dbc79d_100%)] px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-stone-50 shadow-[0_30px_80px_rgba(0,0,0,0.35)] lg:grid-cols-[1.15fr_0.85fr]">
        <div className="hidden bg-[radial-gradient(circle_at_top,_rgba(255,246,220,0.16),transparent_40%),linear-gradient(180deg,#123833_0%,#174941_45%,#0b201d_100%)] p-10 text-stone-100 lg:block">
          <p className="text-sm uppercase tracking-[0.35em] text-emerald-200">Application Design Build</p>
          <h2 className="mt-6 font-serif text-5xl leading-tight">Track all 119 ISMS implementation tasks from one audit-ready workspace.</h2>
          <div className="mt-10 grid grid-cols-2 gap-4">
            {[
              ['23', 'Policy areas'],
              ['5', 'Activity phases'],
              ['4', 'User roles'],
              ['14d', 'Due reminders'],
            ].map(([value, label]) => (
              <div key={label} className="rounded-3xl border border-white/10 bg-white/5 p-5">
                <p className="text-3xl font-semibold">{value}</p>
                <p className="mt-2 text-sm text-stone-300">{label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="p-8 lg:p-12">
          <div className="mb-8">
            <div className="inline-flex rounded-full bg-emerald-100 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-emerald-900">IACL Logo</div>
            <h1 className="mt-6 font-serif text-4xl text-slate-900">ISMS Implementation Tracker</h1>
            <p className="mt-3 text-sm text-slate-600">Sign in with your tracker account. SSO is shown in the design and reserved for a future identity integration.</p>
          </div>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault()
              setSubmitting(true)
              setError('')
              try {
                const response = await api.post('/auth/login', form)
                onAuthenticated(response.data)
              } catch (error) {
                setError(axios.isAxiosError(error) ? error.response?.data?.message ?? 'Unable to sign in.' : 'Unable to sign in.')
              } finally {
                setSubmitting(false)
              }
            }}
          >
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Username / Email</span>
              <input
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none ring-0 transition focus:border-emerald-500"
                value={form.username}
                onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))}
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Password</span>
              <input
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-emerald-500"
                type="password"
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              />
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button className="rounded-2xl border border-slate-300 px-5 py-3 font-semibold text-slate-500" type="button" disabled>
                Sign In with SSO
              </button>
              <button className="rounded-2xl bg-[#133c36] px-5 py-3 font-semibold text-white" type="submit" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </div>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <p className="text-sm text-slate-500">Forgot password? Contact IT Governance.</p>
          </form>
        </div>
      </div>
    </div>
  )
}

function DashboardPage({ user }: { user: User }) {
  const [tasks, setTasks] = useState<TaskListItem[]>([])
  const [policyAreas, setPolicyAreas] = useState<PolicyAreaSummary[]>([])
  const [progress, setProgress] = useState<{ phases: Array<{ phase: string; total: number; done: number }> }>({ phases: [] })

  useEffect(() => {
    void Promise.all([
      api.get<{ items: TaskListItem[] }>('/tasks?page=1&pageSize=500'),
      api.get<PolicyAreaSummary[]>('/policy-areas'),
      api.get<{ phases: Array<{ phase: string; total: number; done: number }> }>('/reports/progress'),
    ]).then(([taskResponse, policyResponse, progressResponse]) => {
      setTasks(taskResponse.data.items)
      setPolicyAreas(policyResponse.data)
      setProgress(progressResponse.data)
    })
  }, [])

  const totals = useMemo(() => {
    const total = tasks.length
    const done = tasks.filter((task) => task.status === 'Done').length
    const inProgress = tasks.filter((task) => task.status === 'In Progress').length
    const overdue = tasks.filter((task) => task.status === 'Overdue').length
    return { total, done, inProgress, overdue, completion: total ? Math.round((done / total) * 100) : 0 }
  }, [tasks])

  const myTasks = tasks.filter((task) => task.responsibleName === user.fullName).sort((left, right) => Number(Boolean(right.targetDate)) - Number(Boolean(left.targetDate)))
  const overdueTasks = tasks.filter((task) => task.status === 'Overdue')
  const chartData = policyAreas.map((area) => ({
    code: area.code,
    Done: area.done,
    'In Progress': area.in_progress,
    Overdue: area.overdue,
  }))

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={ShieldCheck} label="Total Tasks" value={String(totals.total)} accent="bg-[#173f38]" />
        <KpiCard icon={CheckCircle2} label="% Complete" value={`${totals.completion}%`} accent="bg-[#1f6d5b]" />
        <KpiCard icon={AlertCircle} label="Overdue" value={String(totals.overdue)} accent="bg-[#8d3a24]" />
        <KpiCard icon={Clock3} label="In Progress" value={String(totals.inProgress)} accent="bg-[#8f6a23]" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.4fr_0.6fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <BarChart3 className="h-5 w-5 text-emerald-800" />
            <h2 className="font-serif text-2xl text-slate-900">Phase Progress</h2>
          </div>
          <div className="space-y-5">
            {progress.phases.map((phase) => {
              const percent = phase.total ? Math.round((phase.done / phase.total) * 100) : 0
              return (
                <div key={phase.phase}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-800">{phase.phase}</span>
                    <span className="text-slate-500">{phase.done}/{phase.total}</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100">
                    <div className="h-3 rounded-full bg-gradient-to-r from-emerald-800 to-emerald-500" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <FileBadge2 className="h-5 w-5 text-emerald-800" />
            <h2 className="font-serif text-2xl text-slate-900">Policy Area Summary</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="pb-3">Policy Area</th>
                  <th className="pb-3">Total</th>
                  <th className="pb-3">Done</th>
                  <th className="pb-3">In Progress</th>
                  <th className="pb-3">Overdue</th>
                  <th className="pb-3">%</th>
                </tr>
              </thead>
              <tbody>
                {policyAreas.map((area) => (
                  <tr key={area.code} className="border-t border-slate-100">
                    <td className="py-3 font-semibold">{area.code} <span className="font-normal text-slate-500">{area.name}</span></td>
                    <td>{area.total}</td>
                    <td>{area.done}</td>
                    <td>{area.in_progress}</td>
                    <td>{area.overdue}</td>
                    <td>{area.completion}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.48fr_0.52fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-[#173f38] p-6 text-white shadow-sm">
          <h2 className="font-serif text-2xl">Overdue Alert Panel</h2>
          <div className="mt-5 space-y-3">
            {overdueTasks.slice(0, 8).map((task) => (
              <NavLink key={task.id} to={`/tasks/${task.id}`} className="flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3 hover:bg-white/15">
                <div>
                  <p className="font-semibold">{task.id}</p>
                  <p className="text-sm text-emerald-100">{task.responsibleName ?? 'Unassigned'}</p>
                </div>
                <p className="text-sm">{task.targetDate ? `${formatDistanceToNowStrict(new Date(task.targetDate))} overdue` : 'No target date'}</p>
              </NavLink>
            ))}
            {!overdueTasks.length ? <p className="rounded-2xl bg-white/10 px-4 py-3 text-sm text-emerald-100">No overdue tasks right now.</p> : null}
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-serif text-2xl text-slate-900">Stacked Status View</h2>
            <p className="text-sm text-slate-500">Done · In Progress · Overdue by policy area</p>
          </div>
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="code" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="Done" stackId="a" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="In Progress" stackId="a" fill="#ca8a04" />
                <Bar dataKey="Overdue" stackId="a" fill="#dc2626" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-3">
          <MessageSquare className="h-5 w-5 text-emerald-800" />
          <h2 className="font-serif text-2xl text-slate-900">My Tasks</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {myTasks.slice(0, 6).map((task) => (
            <NavLink key={task.id} to={`/tasks/${task.id}`} className="rounded-2xl border border-slate-200 bg-stone-50 p-4 hover:border-emerald-400">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{task.id}</span>
                <StatusBadge status={task.status} />
              </div>
              <p className="mt-3 text-sm text-slate-700">{task.activity}</p>
              <p className="mt-3 text-xs uppercase tracking-[0.25em] text-slate-500">{task.phase}</p>
              <p className="mt-2 text-sm text-slate-500">{task.targetDate ? format(new Date(task.targetDate), 'PPP') : 'Continuous / no target date'}</p>
            </NavLink>
          ))}
          {!myTasks.length ? <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No tasks assigned to you yet.</p> : null}
        </div>
      </section>
    </div>
  )
}

function TasksPage({ user }: { user: User }) {
  const [tasks, setTasks] = useState<TaskListItem[]>([])
  const [policyAreas, setPolicyAreas] = useState<PolicyAreaSummary[]>([])
  const [filters, setFilters] = useState({ policyArea: '', phase: '', status: '', frequency: '', search: '' })

  const load = async () => {
    const params = new URLSearchParams({ page: '1', pageSize: '500' })
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value)
    })
    const [taskResponse, policyResponse] = await Promise.all([
      api.get<{ items: TaskListItem[] }>(`/tasks?${params.toString()}`),
      api.get<PolicyAreaSummary[]>('/policy-areas'),
    ])
    setTasks(taskResponse.data.items)
    setPolicyAreas(policyResponse.data)
  }

  useEffect(() => {
    void load()
  }, [filters.policyArea, filters.phase, filters.status, filters.frequency, filters.search])

  const canEditStatus = (task: TaskListItem) => user.role === 'Admin' || user.role === 'IS Officer' || task.responsibleName === user.fullName

  return (
    <div className="space-y-5">
      <FilterBar filters={filters} onChange={setFilters} policyAreas={policyAreas} />
      <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white/90 shadow-sm">
        <div className="border-b border-slate-200 px-6 py-5">
          <h2 className="font-serif text-2xl text-slate-900">Task List</h2>
          <p className="mt-1 text-sm text-slate-500">Paginated, filterable task tracking with inline status updates for the assignee or elevated roles.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-stone-50 text-slate-500">
              <tr>
                <th className="px-4 py-3">Task ID</th>
                <th className="px-4 py-3">Policy Area</th>
                <th className="px-4 py-3">Phase</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Responsible</th>
                <th className="px-4 py-3">Frequency</th>
                <th className="px-4 py-3">Target Date</th>
                <th className="px-4 py-3">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-4 font-semibold text-emerald-900">
                    <NavLink to={`/tasks/${task.id}`}>{task.id}</NavLink>
                  </td>
                  <td className="px-4 py-4">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">{task.policyArea}</span>
                  </td>
                  <td className="px-4 py-4">
                    <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-slate-700">{task.phase}</span>
                  </td>
                  <td className="px-4 py-4 text-slate-700">{task.activity}</td>
                  <td className="px-4 py-4">
                    {canEditStatus(task) ? (
                      <select
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                        value={task.status}
                        onChange={async (event) => {
                          await api.patch(`/tasks/${task.id}/status`, { status: event.target.value })
                          await load()
                        }}
                      >
                        {statusOptions.map((status) => <option key={status}>{status}</option>)}
                      </select>
                    ) : (
                      <StatusBadge status={task.status} />
                    )}
                  </td>
                  <td className="px-4 py-4">{task.responsibleName ?? 'Unassigned'}</td>
                  <td className="px-4 py-4">{task.frequency}</td>
                  <td className="px-4 py-4">
                    <span className={task.targetDate && task.status !== 'Done' && isPast(new Date(task.targetDate)) ? 'font-semibold text-red-700' : ''}>
                      {task.targetDate ? format(new Date(task.targetDate), 'PPP') : 'Continuous'}
                    </span>
                  </td>
                  <td className="px-4 py-4">{task.evidenceCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function TaskDetailPage({ user }: { user: User }) {
  const params = useParams()
  const taskId = params.taskId
  const [detail, setDetail] = useState<TaskDetail | null>(null)
  const [comment, setComment] = useState('')
  const [uploadState, setUploadState] = useState({ description: '', expectedItem: '' })
  const [file, setFile] = useState<File | null>(null)

  const load = async () => {
    if (!taskId) return
    const response = await api.get<TaskDetail>(`/tasks/${taskId}`)
    setDetail(response.data)
  }

  useEffect(() => {
    void load()
  }, [taskId])

  if (!detail) {
    return <FullscreenMessage label="Loading task detail" compact />
  }

  const canEditStatus = user.role === 'Admin' || user.role === 'IS Officer' || detail.responsibleName === user.fullName
  const canReviewEvidence = user.role === 'Admin' || user.role === 'IS Officer'

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-emerald-900 px-4 py-2 text-sm font-semibold text-white">{detail.id}</span>
          <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-900">{detail.policyArea}</span>
        </div>
        <h2 className="mt-5 font-serif text-3xl text-slate-900">{detail.activity}</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <MetaCard label="Phase" value={detail.phase} />
          <MetaCard label="Frequency" value={detail.frequency} />
          <MetaCard label="Target Date" value={detail.targetDate ? format(new Date(detail.targetDate), 'PPP') : 'Continuous'} />
          <MetaCard label="Responsible" value={detail.responsibleName ?? 'Unassigned'} />
        </div>
        <div className="mt-6">
          <label className="mb-2 block text-sm font-semibold text-slate-700">Status</label>
          {canEditStatus ? (
            <select
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3"
              value={detail.status}
              onChange={async (event) => {
                await api.patch(`/tasks/${detail.id}/status`, { status: event.target.value })
                await load()
              }}
            >
              {statusOptions.map((status) => <option key={status}>{status}</option>)}
            </select>
          ) : (
            <StatusBadge status={detail.status} />
          )}
        </div>
        <div className="mt-6 rounded-3xl bg-stone-50 p-5">
          <h3 className="font-semibold text-slate-900">Remarks / Comments thread</h3>
          <p className="mt-2 text-sm text-slate-500">{detail.remarks || 'No seeded remarks for this task.'}</p>
          <div className="mt-4 space-y-3">
            {detail.comments.map((item) => (
              <div key={item.id} className="rounded-2xl bg-white p-4">
                <p className="font-semibold text-slate-900">{item.authorName}</p>
                <p className="mt-1 text-sm text-slate-700">{item.body}</p>
                <p className="mt-2 text-xs text-slate-500">{format(new Date(item.createdAt), 'PPp')}</p>
              </div>
            ))}
          </div>
          <form
            className="mt-4 flex flex-col gap-3"
            onSubmit={async (event) => {
              event.preventDefault()
              if (!comment.trim()) return
              await api.post(`/tasks/${detail.id}/comments`, { body: comment })
              setComment('')
              await load()
            }}
          >
            <textarea
              className="min-h-28 rounded-2xl border border-slate-200 bg-white px-4 py-3"
              placeholder="Add a comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
            <button className="w-fit rounded-full bg-[#133c36] px-5 py-2.5 font-semibold text-white" type="submit">
              Add comment
            </button>
          </form>
        </div>
        <div className="mt-6 rounded-3xl bg-[#f3ede0] p-5">
          <h3 className="font-semibold text-slate-900">Expected Evidence Checklist</h3>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {detail.evidenceExpected.map((item) => (
              <div key={item} className="flex items-start gap-3 rounded-2xl bg-white px-4 py-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-700" />
                <span className="text-sm text-slate-700">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <UploadCloud className="h-5 w-5 text-emerald-800" />
          <h2 className="font-serif text-2xl text-slate-900">Evidence</h2>
        </div>
        <form
          className="mt-5 space-y-3 rounded-3xl border border-dashed border-emerald-300 bg-emerald-50 p-5"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!file) return
            const payload = new FormData()
            payload.append('file', file)
            payload.append('description', uploadState.description)
            payload.append('expectedItem', uploadState.expectedItem)
            await api.post(`/tasks/${detail.id}/evidence`, payload)
            setFile(null)
            setUploadState({ description: '', expectedItem: '' })
            await load()
          }}
        >
          <input className="block w-full text-sm" type="file" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          <input
            className="w-full rounded-2xl border border-slate-300 px-4 py-3"
            value={uploadState.description}
            onChange={(event) => setUploadState((current) => ({ ...current, description: event.target.value }))}
            placeholder="Evidence description"
          />
          <select
            className="w-full rounded-2xl border border-slate-300 px-4 py-3"
            value={uploadState.expectedItem}
            onChange={(event) => setUploadState((current) => ({ ...current, expectedItem: event.target.value }))}
          >
            <option value="">Link to expected evidence item</option>
            {detail.evidenceExpected.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <button className="rounded-full bg-[#133c36] px-5 py-2.5 font-semibold text-white" type="submit">Upload Evidence</button>
        </form>
        <div className="mt-6 space-y-3">
          {detail.evidence.map((item) => (
            <div key={item.id} className="rounded-3xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{item.fileName}</p>
                  <p className="text-sm text-slate-500">
                    v{item.version} · {item.uploadedByName} · {format(new Date(item.uploadDate), 'PPp')}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${item.approvalStatus === 'Approved' ? 'bg-emerald-100 text-emerald-900' : item.approvalStatus === 'Rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                  {item.approvalStatus}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-700">{item.description || 'No evidence description provided.'}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="rounded-full border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700" href={`/api/evidence/files/${item.id}`} target="_blank" rel="noreferrer">
                  View
                </a>
                {canReviewEvidence ? (
                  <>
                    <button className="rounded-full bg-emerald-700 px-3 py-2 text-sm font-semibold text-white" onClick={async () => { await api.patch(`/tasks/${detail.id}/evidence/${item.id}/approve`, { approvalStatus: 'Approved', approvalComment: 'Approved in tracker' }); await load() }}>
                      Approve
                    </button>
                    <button className="rounded-full bg-red-700 px-3 py-2 text-sm font-semibold text-white" onClick={async () => { await api.patch(`/tasks/${detail.id}/evidence/${item.id}/approve`, { approvalStatus: 'Rejected', approvalComment: 'Rejected in tracker' }); await load() }}>
                      Reject
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <details className="mt-6 rounded-3xl bg-stone-50 p-5">
          <summary className="cursor-pointer font-semibold text-slate-900">Change History</summary>
          <div className="mt-4 space-y-3">
            {detail.history.map((item) => (
              <div key={item.id} className="rounded-2xl bg-white p-4">
                <p className="font-semibold text-slate-900">{item.action}</p>
                <p className="mt-1 text-sm text-slate-600">{item.userName ?? 'System'} · {format(new Date(item.timestamp), 'PPp')}</p>
                <pre className="mt-3 overflow-x-auto rounded-2xl bg-slate-900 p-4 text-xs text-slate-100">{JSON.stringify({ old: item.oldValue, next: item.newValue }, null, 2)}</pre>
              </div>
            ))}
          </div>
        </details>
      </section>
    </div>
  )
}

function EvidencePage() {
  const [items, setItems] = useState<Array<{ id: string; taskId: string; policyArea: string; fileName: string; uploadDate: string; approvalStatus: string; uploadedByName: string }>>([])
  const [filters, setFilters] = useState({ policyArea: '', taskId: '', approvalStatus: '' })

  useEffect(() => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value)
    })
    void api.get(`/evidence?${params.toString()}`).then((response) => setItems(response.data))
  }, [filters.policyArea, filters.taskId, filters.approvalStatus])

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-sm md:grid-cols-3">
        <input className="rounded-2xl border border-slate-300 px-4 py-3" placeholder="Policy area" value={filters.policyArea} onChange={(event) => setFilters((current) => ({ ...current, policyArea: event.target.value }))} />
        <input className="rounded-2xl border border-slate-300 px-4 py-3" placeholder="Task ID" value={filters.taskId} onChange={(event) => setFilters((current) => ({ ...current, taskId: event.target.value }))} />
        <select className="rounded-2xl border border-slate-300 px-4 py-3" value={filters.approvalStatus} onChange={(event) => setFilters((current) => ({ ...current, approvalStatus: event.target.value }))}>
          <option value="">Approval status</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>
      <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white/90 shadow-sm">
        <div className="border-b border-slate-200 px-6 py-5">
          <h2 className="font-serif text-2xl text-slate-900">Evidence Explorer</h2>
          <p className="mt-1 text-sm text-slate-500">Auditor-friendly filtering by policy area, task, and approval status.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-stone-50 text-slate-500">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Policy Area</th>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Uploader</th>
                <th className="px-4 py-3">Upload Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-slate-100">
                  <td className="px-4 py-4">{item.taskId}</td>
                  <td className="px-4 py-4">{item.policyArea}</td>
                  <td className="px-4 py-4">{item.fileName}</td>
                  <td className="px-4 py-4">{item.uploadedByName}</td>
                  <td className="px-4 py-4">{format(new Date(item.uploadDate), 'PPp')}</td>
                  <td className="px-4 py-4"><span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold">{item.approvalStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function ReportsPage() {
  const [policyArea, setPolicyArea] = useState('')
  const [summary, setSummary] = useState<{ policyAreas: Array<{ policyArea: string; total: number; done: number; inProgress: number; overdue: number }> }>({ policyAreas: [] })

  useEffect(() => {
    void api.get('/reports/progress').then((response) => setSummary(response.data))
  }, [])

  const downloadReport = async (formatType: 'xlsx' | 'pdf', reportType: 'task-list' | 'overdue' | 'policy-audit' | 'progress') => {
    const response = await api.post('/reports/export', { format: formatType, reportType, policyArea: policyArea || undefined }, { responseType: 'blob' })
    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = `${reportType}.${formatType}`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
      <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
        <h2 className="font-serif text-2xl text-slate-900">Reports & Export</h2>
        <p className="mt-2 text-sm text-slate-500">Generate XLSX and PDF outputs for management review, overdue follow-up, and auditor-ready evidence packs.</p>
        <select className="mt-5 w-full rounded-2xl border border-slate-300 px-4 py-3" value={policyArea} onChange={(event) => setPolicyArea(event.target.value)}>
          <option value="">All policy areas</option>
          {summary.policyAreas.map((item) => <option key={item.policyArea} value={item.policyArea}>{item.policyArea}</option>)}
        </select>
        <div className="mt-5 space-y-3">
          <ReportButton label="Export full task list (XLSX)" onClick={() => downloadReport('xlsx', 'task-list')} />
          <ReportButton label="Management progress report (PDF)" onClick={() => downloadReport('pdf', 'progress')} />
          <ReportButton label="Auditor-ready policy report (PDF)" onClick={() => downloadReport('pdf', 'policy-audit')} />
          <ReportButton label="Overdue report (XLSX)" onClick={() => downloadReport('xlsx', 'overdue')} />
        </div>
      </section>
      <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-sm">
        <h2 className="font-serif text-2xl text-slate-900">Progress Snapshot</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {summary.policyAreas.map((item) => (
            <div key={item.policyArea} className="rounded-3xl border border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-slate-900">{item.policyArea}</p>
                <p className="text-sm text-slate-500">{item.done}/{item.total} done</p>
              </div>
              <div className="mt-3 h-3 rounded-full bg-slate-100">
                <div className="h-3 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-400" style={{ width: `${item.total ? (item.done / item.total) * 100 : 0}%` }} />
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                <span>In Progress: {item.inProgress}</span>
                <span>Overdue: {item.overdue}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function FilterBar({
  filters,
  onChange,
  policyAreas,
}: {
  filters: { policyArea: string; phase: string; status: string; frequency: string; search: string }
  onChange: React.Dispatch<React.SetStateAction<{ policyArea: string; phase: string; status: string; frequency: string; search: string }>>
  policyAreas: PolicyAreaSummary[]
}) {
  return (
    <div className="sticky top-[8.4rem] z-20 grid gap-3 rounded-[2rem] border border-slate-200 bg-white/90 p-5 shadow-sm backdrop-blur md:grid-cols-5">
      <select className="rounded-2xl border border-slate-300 px-4 py-3" value={filters.policyArea} onChange={(event) => onChange((current) => ({ ...current, policyArea: event.target.value }))}>
        <option value="">Policy Area</option>
        {policyAreas.map((area) => <option key={area.code} value={area.code}>{area.code}</option>)}
      </select>
      <select className="rounded-2xl border border-slate-300 px-4 py-3" value={filters.phase} onChange={(event) => onChange((current) => ({ ...current, phase: event.target.value }))}>
        <option value="">Phase</option>
        {['Communicate', 'Establish', 'Design & Develop', 'Implement', 'Review & Improve'].map((phase) => <option key={phase}>{phase}</option>)}
      </select>
      <select className="rounded-2xl border border-slate-300 px-4 py-3" value={filters.status} onChange={(event) => onChange((current) => ({ ...current, status: event.target.value }))}>
        <option value="">Status</option>
        {statusOptions.map((status) => <option key={status}>{status}</option>)}
      </select>
      <select className="rounded-2xl border border-slate-300 px-4 py-3" value={filters.frequency} onChange={(event) => onChange((current) => ({ ...current, frequency: event.target.value }))}>
        <option value="">Frequency</option>
        {['One-time', 'Periodic', 'Continuous', 'As Needed'].map((frequency) => <option key={frequency}>{frequency}</option>)}
      </select>
      <input className="rounded-2xl border border-slate-300 px-4 py-3" placeholder="Search task / activity" value={filters.search} onChange={(event) => onChange((current) => ({ ...current, search: event.target.value }))} />
    </div>
  )
}

function KpiCard({ icon: Icon, label, value, accent }: { icon: typeof ShieldCheck; label: string; value: string; accent: string }) {
  return (
    <div className={`${accent} rounded-[2rem] p-5 text-white shadow-sm`}>
      <div className="flex items-center justify-between">
        <p className="text-sm uppercase tracking-[0.2em] text-white/75">{label}</p>
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-8 font-serif text-5xl">{value}</p>
    </div>
  )
}

function StatusBadge({ status }: { status: TaskStatus }) {
  const classes = status === 'Done'
    ? 'bg-emerald-100 text-emerald-900'
    : status === 'In Progress'
      ? 'bg-amber-100 text-amber-900'
      : status === 'Overdue'
        ? 'bg-red-100 text-red-800'
        : 'bg-slate-100 text-slate-700'

  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${classes}`}>{status}</span>
}

function MetaCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-stone-50 p-4">
      <p className="text-xs uppercase tracking-[0.25em] text-slate-500">{label}</p>
      <p className="mt-2 font-semibold text-slate-900">{value}</p>
    </div>
  )
}

function ReportButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-stone-50 px-4 py-4 text-left font-semibold text-slate-900 transition hover:border-emerald-500 hover:bg-emerald-50" onClick={onClick}>
      <span>{label}</span>
      <Download className="h-4 w-4" />
    </button>
  )
}

function FullscreenMessage({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <div className={`flex ${compact ? 'min-h-[30vh]' : 'min-h-screen'} items-center justify-center`}>
      <div className="inline-flex items-center gap-3 rounded-full bg-white px-5 py-3 shadow-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm font-semibold text-slate-700">{label}</span>
      </div>
    </div>
  )
}

export default App
