import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Provider } from "react-redux";
import "./index.css";
import App from "./App.jsx";
import { store } from "./app/store";

// NOTE: StrictMode is intentionally NOT used. In dev it double-mounts every
// component, which makes the Agora SDK abort an in-flight channel join
// (OPERATION_ABORTED: cancel token canceled) because the call hook's unmount
// cleanup fires leaveCall() mid-join. Disabling it gives calls a clean,
// single mount/join lifecycle (matching production behaviour).
createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </Provider>,
)
