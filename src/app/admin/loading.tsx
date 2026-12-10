import AdminPageSkeleton from "@/components/admin/AdminPageSkeleton";

export default function AdminLoading() {
  return (
    <div className="p-4 md:p-8">
      <AdminPageSkeleton rows={6} />
    </div>
  );
}
