import { decideApproval } from "@/app/actions/approvals";

export function ApprovalButtons({ approvalId }: { approvalId: number }) {
  return (
    <form action={decideApproval} className="row">
      <input type="hidden" name="approvalId" value={approvalId} />
      <button className="btn btn-sm btn-primary" name="decision" value="approve">
        Approve
      </button>
      <button className="btn btn-sm btn-danger" name="decision" value="reject">
        Reject
      </button>
    </form>
  );
}
