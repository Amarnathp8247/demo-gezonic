import { useState } from "react";
import { useNavigate } from "react-router-dom";
import apiClient from "../api/apiClient"; 
import "./Navbar.css";

function Navbar() {
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return; // prevent double-click
    setLoggingOut(true);

    try {
      // ✅ Call backend logout API (clears cookies server-side)
      await apiClient.post("/auth/logout");
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      // ✅ Always clear client-side data
      localStorage.clear();
      sessionStorage.clear();

      // ✅ Redirect user to login page
      navigate("/login", { replace: true });

      setLoggingOut(false);
    }
  };

  const navigateTo = (path) => navigate(path);

  return (
    <nav className="nav">
      <div className="nav-brand">
        <h2>Secure App</h2>
      </div>

      <div className="nav-menu">
        <button className="nav-link" onClick={() => navigateTo("/dashboard")}>
          Dashboard
        </button>
        <button className="nav-link" onClick={() => navigateTo("/products")}>
          Products
        </button>
      </div>

      <div className="nav-actions">
        <button 
          className="logout-btn" 
          onClick={handleLogout} 
          disabled={loggingOut}
        >
          <span className="logout-icon">🚪</span>
          {loggingOut ? "Logging out..." : "Logout"}
        </button>
      </div>
    </nav>
  );
}

export default Navbar;
