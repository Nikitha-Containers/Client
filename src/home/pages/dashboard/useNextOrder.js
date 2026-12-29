import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import server from "../../../server/server";

// After saving, open the next new order of this department by due date.
export default function useNextOrder({ list, editor }) {
  const navigate = useNavigate();
  return async function openNext(id) {
    try {
      const { data } = await server.get(
        "/design/next/" + encodeURIComponent(id),
      );
      if (data) {
        navigate(editor, { replace: true, state: data });
        window.scrollTo(0, 0);
        return;
      }
      toast.info("No new orders are left");
    } catch {
      toast.error("Could not open the next order. Choose it from the list.");
    }
    navigate(list, { replace: true });
  };
}
