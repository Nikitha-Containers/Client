import Coming from "../work/Coming";
import TeamDashboard from "../work/TeamDashboard";

export default function PrintingTeamDashboard() {
  return (
    <TeamDashboard team="printingteam" editor="/edit_printingteam">
      <Coming title="Printing" />
    </TeamDashboard>
  );
}
