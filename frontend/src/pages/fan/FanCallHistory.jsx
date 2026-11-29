import { useOutletContext } from "react-router-dom";
import CallActivityDashboard from "../../components/calls/CallActivityDashboard";

function FanCallHistory() {
  const outletContext = useOutletContext() || {};
  const stats = outletContext.stats || {};
  const { callHistory } = stats;

  return (
    <CallActivityDashboard
      mode="fan"
      profile={outletContext.profile || null}
      initialCallHistory={callHistory || []}
    />
  );
}

export default FanCallHistory;
