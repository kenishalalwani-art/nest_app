import { BarChart3, Building2, ClipboardList, HandHeart, HeartHandshake, History, Inbox, LayoutDashboard, PackageCheck, Package, Settings, Store, Truck, User, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Role } from '../../lib/types'

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }

/** Only pages that exist. Each route is registered in App.tsx under the same role. */
export const NAV: Record<Role, NavItem[]> = {
  admin: [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/users', label: 'Users', icon: Users },
    { to: '/app/restaurants', label: 'Restaurants', icon: Store },
    { to: '/app/ngos', label: 'NGOs', icon: Building2 },
    { to: '/app/volunteers', label: 'Volunteers', icon: HandHeart },
    { to: '/app/donations', label: 'Donations', icon: Package },
    { to: '/app/allocations', label: 'Allocations', icon: ClipboardList },
    { to: '/app/deliveries', label: 'Deliveries', icon: Truck },
    { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ],
  donor: [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/donations', label: 'My Donations', icon: Package },
    { to: '/app/offers', label: 'Incoming Offers', icon: Inbox },
    { to: '/app/history', label: 'Donation History', icon: History },
    { to: '/app/profile', label: 'Profile', icon: User },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ],
  ngo: [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/requirements', label: 'Food Requirements', icon: ClipboardList },
    { to: '/app/available', label: 'Available Donations', icon: Package },
    { to: '/app/offers', label: 'Incoming Offers', icon: Inbox },
    { to: '/app/allocations', label: 'My Allocations', icon: PackageCheck },
    { to: '/app/deliveries', label: 'Deliveries', icon: Truck },
    { to: '/app/history', label: 'History', icon: History },
    { to: '/app/profile', label: 'Profile', icon: User },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ],
  volunteer: [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/tasks', label: 'Available Tasks', icon: HeartHandshake },
    { to: '/app/deliveries', label: 'My Deliveries', icon: Truck },
    { to: '/app/history', label: 'Delivery History', icon: History },
    { to: '/app/profile', label: 'Profile', icon: User },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ],
}

export const ROLE_LABEL: Record<Role, string> = { donor: 'Restaurant / Donor', ngo: 'NGO / Recipient', volunteer: 'Volunteer', admin: 'Administrator' }
