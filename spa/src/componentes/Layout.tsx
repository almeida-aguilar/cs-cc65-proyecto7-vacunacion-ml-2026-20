import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar.tsx'

/** Sidebar fijo a la izquierda y contenido con scroll propio sobre color/bg. */
export function Layout() {
  return (
    <div className="flex h-full overflow-hidden bg-bg">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </div>
    </div>
  )
}
