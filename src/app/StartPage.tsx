import { lazy } from 'react'
import { useNavMode } from './navMode'

const Home = lazy(async () => ({ default: (await import('@/features/guided/HomePage')).HomePage }))
const Dashboard = lazy(async () => ({ default: (await import('@/features/dashboard/DashboardPage')).DashboardPage }))

/** The start page follows the menu: the guided Home, or the Dashboard with the full menu. */
export function Start() {
  return useNavMode() === 'guided' ? <Home /> : <Dashboard />
}
