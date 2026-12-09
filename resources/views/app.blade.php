<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => ($appearance ?? 'system') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">
        <meta name="theme-color" content="#285d46">
        <meta name="apple-mobile-web-app-capable" content="yes">
        <meta name="apple-mobile-web-app-title" content="Family Gathering">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: oklch(1 0 0);
            }

            html.dark {
                background-color: oklch(0.145 0 0);
            }
            #app-splash {
                position: fixed;
                z-index: 9999;
                inset: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 16px;
                padding: max(20px, env(safe-area-inset-top)) 20px max(20px, env(safe-area-inset-bottom));
                background: #0d432c;
                color: #fffefa;
                font-family: system-ui, sans-serif;
                text-align: center;
                transition: opacity 300ms ease;
            }
            #app-splash.app-splash-leaving {
                opacity: 0;
                pointer-events: none;
            }
            #app-splash img {
                display: block;
                width: auto;
                max-width: min(100%, 400px);
                max-height: min(72vh, 640px);
                max-height: min(72dvh, 640px);
                object-fit: contain;
            }
            #app-splash p {
                margin: 0;
                font-size: 13px;
                letter-spacing: 0.03em;
            }
            #app-splash button {
                min-height: 44px;
                padding: 10px 18px;
                border: 0;
                border-radius: 10px;
                background: #fffefa;
                color: #0d432c;
                font: 700 13px system-ui, sans-serif;
            }
            #app-splash button[hidden], #app-splash img[hidden] {
                display: none;
            }
            @media (prefers-reduced-motion: reduce) {
                #app-splash { transition: none; }
            }
        </style>

        <link rel="icon" href="/favicon.ico?v=family-gathering" sizes="any">
        <link rel="icon" href="/family-gathering-favicon.png" type="image/png" sizes="64x64">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=family-gathering">
        <link rel="manifest" href="/manifest.webmanifest">
        <link rel="preload" href="/splash-family.png" as="image">

        @fonts

        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ config('app.name', 'Laravel') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased" data-approved-participant="{{ auth()->user()?->role === 'peserta' && auth()->user()?->is_approved ? '1' : '0' }}">
        <div id="app-splash" role="status" aria-live="polite">
            <img src="/splash-family.png" width="768" height="1086" alt="Family Gathering Klinik PEC dan Optik Melati">
            <p id="app-splash-message">Menyiapkan perjalanan...</p>
            <button type="button" id="app-splash-retry" hidden>Muat ulang</button>
        </div>
        <noscript>
            <style>#app-splash { display: none; }</style>
            <p>Aktifkan JavaScript untuk membuka aplikasi.</p>
        </noscript>
        <script>
            (function () {
                const splash = document.getElementById('app-splash');
                const image = splash.querySelector('img');
                const message = document.getElementById('app-splash-message');
                const retry = document.getElementById('app-splash-retry');
                const started = performance.now();
                let displayed = started;
                let ready = false;
                let imageSettled = false;
                let closing = false;

                function close() {
                    if (closing) return;
                    closing = true;
                    splash.classList.add('app-splash-leaving');
                    window.setTimeout(() => splash.remove(), 300);
                }

                function finishWhenReady() {
                    if (!ready || !imageSettled || closing) return;
                    window.setTimeout(close, Math.max(0, 1500 - (performance.now() - displayed)));
                }

                function imageFinished() {
                    if (imageSettled) return;
                    imageSettled = true;
                    if (!image.naturalWidth) {
                        image.hidden = true;
                        console.error('Gambar splash gagal dimuat.');
                    } else {
                        displayed = performance.now();
                    }
                    finishWhenReady();
                }

                image.addEventListener('load', imageFinished, { once: true });
                image.addEventListener('error', imageFinished, { once: true });
                if (image.complete) imageFinished();
                window.addEventListener('family-app-ready', () => {
                    ready = true;
                    finishWhenReady();
                }, { once: true });
                retry.addEventListener('click', () => window.location.reload());
                window.setTimeout(() => {
                    if (closing) return;
                    if (ready) {
                        console.error('Gambar splash terlalu lama dimuat.');
                        close();
                    } else {
                        message.textContent = 'Aplikasi belum dapat dimuat. Periksa koneksi, lalu coba lagi.';
                        retry.hidden = false;
                    }
                }, 8000);
            })();
        </script>
        <x-inertia::app />
    </body>
</html>
