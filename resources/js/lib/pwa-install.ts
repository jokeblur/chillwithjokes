type InstallPrompt = Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let pending: InstallPrompt | null = null;
const listeners = new Set<() => void>();

function notify() {
    listeners.forEach((listener) => listener());
}

window.addEventListener('beforeinstallprompt', (event) => {
    if (!window.matchMedia('(max-width: 768px)').matches) return;
    event.preventDefault();
    pending = event as InstallPrompt;
    notify();
});

window.addEventListener('appinstalled', () => {
    pending = null;
    notify();
});

export function takeInstallPrompt(): InstallPrompt | null {
    const prompt = pending;
    pending = null;
    notify();
    return prompt;
}

export function subscribeToInstall(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
