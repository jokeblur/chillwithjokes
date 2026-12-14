import type { UserRank } from '@/types';

export function UserRankBadge({ rank }: { rank: UserRank }) {
    const stars = rank.stars > 0 ? '★'.repeat(rank.stars) : 'Tanpa bintang';

    return (
        <span
            className="trip-profile-rank"
            aria-label={`${rank.titles.join(', ')}, ${rank.stars} bintang`}
        >
            <span>{rank.titles.join(' · ')}</span>
            <span aria-hidden="true">{stars}</span>
        </span>
    );
}
