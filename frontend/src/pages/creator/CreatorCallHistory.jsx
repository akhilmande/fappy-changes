import { useOutletContext } from "react-router-dom";
import CallActivityDashboard from "../../components/calls/CallActivityDashboard";

function CreatorCallHistory() {
  const outletContext = useOutletContext() || {};
  const { profile, stats } = outletContext;
  const callHistory = stats?.callHistory || [];

  return (
    <CallActivityDashboard
      mode="creator"
      profile={profile || null}
      initialCallHistory={callHistory}
    />
  );
}

export default CreatorCallHistory;
