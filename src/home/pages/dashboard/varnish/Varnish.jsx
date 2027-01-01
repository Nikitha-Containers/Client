import Coming from "../work/Coming";
import TeamDashboard from "../work/TeamDashboard";

export default function Varnish() {
  return (
    <TeamDashboard team="varnish" editor="/edit_varnish">
      <Coming title="Varnish" />
    </TeamDashboard>
  );
}
