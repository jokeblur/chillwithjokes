import type { Auth } from '@/types/auth';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            canHearTripMusic: boolean;
            quizQuestionSubmission: {
                allowed: boolean;
                submitted: number;
                limit: number;
                questions: {
                    id: number;
                    question: string;
                    answer: string | null;
                    correctRespondents: number;
                    incorrectRespondents: number;
                }[];
            };
            realtime: {
                enabled: boolean;
                key: string | null;
                host: string | null;
                port: number;
                scheme: 'http' | 'https';
            };
            sidebarOpen: boolean;
            [key: string]: unknown;
        };
    }
}
