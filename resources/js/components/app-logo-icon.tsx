import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export default function AppLogoIcon({
    className,
    ...props
}: ComponentProps<'img'>) {
    return (
        <img
            src="/family-gathering-logo.png"
            alt="Family Gathering"
            className={cn('aspect-square object-contain', className)}
            {...props}
        />
    );
}
