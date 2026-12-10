const BLOCK =
  "animate-breathe rounded bg-black/[0.06] dark:bg-white/[0.08]";

export default function AdminPageSkeleton({
  rows = 5,
  cards = 4,
  showHeader = true,
}: {
  rows?: number;
  cards?: number;
  showHeader?: boolean;
}) {
  return (
    <div className="space-y-4">
      {/* 标题 + 操作按钮 */}
      {showHeader && (
        <div className="flex items-center justify-between">
          <div className={`h-7 w-28 ${BLOCK}`} />
          <div className={`h-9 w-24 rounded-lg ${BLOCK}`} />
        </div>
      )}

      {cards > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: cards }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl bg-white p-4 dark:bg-adm-card"
            >
              <div className={`mb-3 h-3 w-16 ${BLOCK}`} />
              <div className={`h-7 w-20 ${BLOCK}`} />
            </div>
          ))}
        </div>
      )}

      {/* 列表 / 表单区域 */}
      <div className="space-y-3 rounded-xl bg-white p-4 dark:bg-adm-card">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className={`h-10 w-10 shrink-0 rounded-lg ${BLOCK}`} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className={`h-4 ${i % 2 === 0 ? "w-1/3" : "w-1/2"} ${BLOCK}`} />
              <div className={`h-3 w-2/3 ${BLOCK}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
