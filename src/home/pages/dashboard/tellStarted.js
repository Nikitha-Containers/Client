import { toast } from "react-toastify";
import server from "../../../server/server";

// Tell Planning that the work is running, so that nobody moves it. The timer
// of the team goes on even when this fails.
export default function tellStarted(design) {
  if (!design?.unique_id) return;
  server
    .post("/design/start", { unique_id: design.unique_id })
    .catch(() =>
      toast.warning("Planning could not be told that the work has started.", {
        toastId: "start-" + design.unique_id,
      }),
    );
}
