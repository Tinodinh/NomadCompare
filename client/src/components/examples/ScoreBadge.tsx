import ScoreBadge from '../ScoreBadge';

export default function ScoreBadgeExample() {
  return (
    <div className="flex gap-4 items-center p-4">
      <ScoreBadge score={85} size="sm" />
      <ScoreBadge score={55} size="md" />
      <ScoreBadge score={25} size="lg" />
    </div>
  );
}
