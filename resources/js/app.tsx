import { createInertiaApp } from '@inertiajs/react';
import { useEffect } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CurrentActivityPopup } from '@/components/current-activity-popup';
import { TripMusicPlayer } from '@/components/trip-music-player';
import { UsageHeartbeat } from '@/components/usage-heartbeat';
import { initializeTheme } from '@/hooks/use-appearance';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';
import '@/lib/pwa-install';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

function AppReady() {
    useEffect(() => {
        window.dispatchEvent(new Event('family-app-ready'));
    }, []);

    return null;
}

function TripMusicLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            {children}
            <TripMusicPlayer />
        </>
    );
}

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name === 'welcome' ||
                name === 'dashboard' ||
                name === 'head-breaker' ||
                name === 'rundown' ||
                name === 'packing' ||
                name === 'trip-info' ||
                name === 'gallery' ||
                name === 'awards' ||
                name === 'certificate' ||
                name === 'personal-packing' ||
                name === 'admin/participants' ||
                name === 'admin/activity-report' ||
                name === 'auth/login' ||
                name === 'auth/register' ||
                name === 'settings/profile':
                return TripMusicLayout;
            case name.startsWith('auth/'):
                return [TripMusicLayout, AuthLayout];
            case name.startsWith('settings/'):
                return [TripMusicLayout, AppLayout, SettingsLayout];
            default:
                return [TripMusicLayout, AppLayout];
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <AppReady />
                <CurrentActivityPopup />
                <UsageHeartbeat />
                <Toaster />
            </TooltipProvider>
        );
    },
    progress: {
        color: '#4B5563',
    },
});

// This will set light / dark mode on load...
initializeTheme();

if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
        void navigator.serviceWorker
            .register('/sw.js')
            .catch((error: unknown) => {
                console.error('Service worker gagal didaftarkan:', error);
            });
    });
}
