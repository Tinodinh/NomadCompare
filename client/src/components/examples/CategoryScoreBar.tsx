import CategoryScoreBar from '../CategoryScoreBar';

export default function CategoryScoreBarExample() {
  return (
    <div className="space-y-4 p-4 max-w-md">
      <CategoryScoreBar category="Economic" score={85} />
      <CategoryScoreBar category="Safety" score={62} />
      <CategoryScoreBar category="Housing" score={38} />
    </div>
  );
}
