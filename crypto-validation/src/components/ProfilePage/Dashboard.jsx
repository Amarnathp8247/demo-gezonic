import { useState, useEffect } from "react";
import apiClient from "../../api/apiClient";
import {
  decryptAESKey,
  decryptAES,
  sessionKeys,
  base64ToUint8Array,
} from "../../crypto/crypto.helper";
import "./Dashboard.css";

function Dashboard() {
  const [csrfToken, setCsrfToken] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [userData, setUserData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState({
    totalOrders: 0,
    completedOrders: 0,
    pendingOrders: 0
  });

  // Fetch user profile
  useEffect(() => {
    const fetchUserProfile = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const res = await apiClient.get("/auth/profile", { withCredentials: true });
        const { encryptedKey, iv, ciphertext } = res.data;

        let user = null;
        if (encryptedKey && iv && ciphertext) {
          if (!sessionKeys.privateKey) throw new Error("Private key missing.");
          const aesKey = await decryptAESKey(encryptedKey, sessionKeys.privateKey);
          const decryptedData = await decryptAES(
            base64ToUint8Array(ciphertext),
            aesKey,
            base64ToUint8Array(iv)
          );
          user = decryptedData?.user;
        } else {
          user = res.data.user;
        }

        if (user) {
          setUserData({
            name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Unnamed User",
            email: user.email,
            joinDate: user.joinDate || "Unknown",
            lastLogin: user.lastLogin || "Unknown",
            status: user.status || "active",
          });
        }
      } catch (err) {
        console.error("❌ Failed to fetch user profile:", err);
        setError("Failed to load user profile. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserProfile();
  }, []);

  // Fetch CSRF token
  const fetchCsrfToken = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/csrf/token", { withCredentials: true });
      const { encryptedKey, iv, ciphertext } = res.data;
      if (!encryptedKey || !iv || !ciphertext) throw new Error("Invalid encrypted response");

      const aesKey = await decryptAESKey(encryptedKey, sessionKeys.privateKey);
      const decryptedData = await decryptAES(
        base64ToUint8Array(ciphertext),
        aesKey,
        base64ToUint8Array(iv)
      );

      if (decryptedData?.csrfToken) setCsrfToken(decryptedData.csrfToken);
      else throw new Error("No CSRF token in decrypted response");
    } catch (err) {
      console.error("❌ Failed to fetch CSRF token:", err);
      setError("Failed to fetch CSRF token. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch orders list
  const fetchOrders = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/orders/list", { withCredentials: true });
      const { encryptedKey, iv, ciphertext } = res.data;

      let ordersData = [];
      if (encryptedKey && iv && ciphertext) {
        if (!sessionKeys.privateKey) throw new Error("Private key missing.");
        const aesKey = await decryptAESKey(encryptedKey, sessionKeys.privateKey);
        const decryptedData = await decryptAES(
          base64ToUint8Array(ciphertext),
          aesKey,
          base64ToUint8Array(iv)
        );
        ordersData = decryptedData?.data || [];
      } else if (res.data?.data) {
        ordersData = res.data.data;
      }

      setOrders(ordersData);
      
      // Calculate stats
      const completed = ordersData.filter(order => order.status === 'completed').length;
      const pending = ordersData.filter(order => order.status === 'pending').length;
      
      setStats({
        totalOrders: ordersData.length,
        completedOrders: completed,
        pendingOrders: pending
      });
    } catch (err) {
      console.error("❌ Failed to fetch orders:", err);
      setError("Failed to load orders. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Load orders when Orders tab is active
  useEffect(() => {
    if (activeTab === "orders" || activeTab === "overview") {
      fetchOrders();
    }
  }, [activeTab]);

  if (isLoading && !userData) return <div className="loading">Loading profile...</div>;
  if (error && !userData) return <div className="error">Error: {error}</div>;
  if (!userData) return null;

  return (
    <div className="dashboard">
      <div className="container">
        {/* Profile Header */}
        <div className="profile-header">
          <div className="profile-avatar">
            <div className="avatar-circle">{userData.name.charAt(0)}</div>
            <div className={`profile-badge ${userData.status}`}>{userData.status}</div>
          </div>
          <div className="profile-info">
            <h1>{userData.name}</h1>
            <p className="profile-email">{userData.email}</p>
            <div className="profile-meta">
              <span className="meta-item">Member since {userData.joinDate}</span>
              <span className="meta-item">Last login: {userData.lastLogin}</span>
            </div>
          </div>
          <button className="edit-profile-btn">Edit Profile</button>
        </div>

        {/* Tabs */}
        <div className="profile-tabs">
          <button
            className={`tab-btn ${activeTab === "overview" ? "active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            Overview
          </button>
          <button
            className={`tab-btn ${activeTab === "security" ? "active" : ""}`}
            onClick={() => setActiveTab("security")}
          >
            Security
          </button>
          <button
            className={`tab-btn ${activeTab === "activity" ? "active" : ""}`}
            onClick={() => setActiveTab("activity")}
          >
            Activity
          </button>
          <button
            className={`tab-btn ${activeTab === "orders" ? "active" : ""}`}
            onClick={() => setActiveTab("orders")}
          >
            Orders
          </button>
        </div>

        {/* Tab Content */}
        <div className="dashboard-content">
          {activeTab === "overview" && (
            <div className="tab-content">
              <h2>Account Overview</h2>
              
              {/* Stats Grid */}
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-value">{stats.totalOrders}</div>
                  <div className="stat-label">Total Orders</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{stats.completedOrders}</div>
                  <div className="stat-label">Completed</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{stats.pendingOrders}</div>
                  <div className="stat-label">Pending</div>
                </div>
              </div>

              {/* Recent Orders Preview */}
              <div className="recent-section">
                <h3>Recent Orders</h3>
                {orders.slice(0, 3).length > 0 ? (
                  <div className="orders-preview">
                    {orders.slice(0, 3).map((order) => (
                      <div key={order.id} className="order-preview-card">
                        <div className="order-preview-header">
                          <span className="order-id">Order #{order.id}</span>
                          <span className={`status-badge ${order.status}`}>
                            {order.status}
                          </span>
                        </div>
                        <div className="order-preview-details">
                          <span className="order-total">₹{order.totalPrice}</span>
                          <span className="order-date">{new Date(order.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="no-data">No recent orders</p>
                )}
                {orders.length > 3 && (
                  <button 
                    className="view-all-btn"
                    onClick={() => setActiveTab("orders")}
                  >
                    View All Orders
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === "security" && (
            <div className="tab-content">
              <h2>Security Settings</h2>
              <div className="security-card">
                <h3>CSRF Token</h3>
                <p>Your CSRF token helps secure your requests against cross-site attacks.</p>
                <button onClick={fetchCsrfToken} className="btn" disabled={isLoading}>
                  {isLoading ? "Fetching..." : "Get CSRF Token"}
                </button>
                {error && <p className="error-message">{error}</p>}
                {csrfToken && (
                  <div className="token-display">
                    <p>Your CSRF Token:</p>
                    <div className="token-value">{csrfToken}</div>
                    <p className="token-note">
                      This token is valid for your current session and should be
                      included in secure requests.
                    </p>
                  </div>
                )}
              </div>
              
              <div className="security-card">
                <h3>Two-Factor Authentication</h3>
                <p>Add an extra layer of security to your account.</p>
                <button className="btn-outline">Enable 2FA</button>
              </div>
            </div>
          )}

          {activeTab === "activity" && (
            <div className="tab-content">
              <h2>Account Activity</h2>
              <div className="activity-log">
                <div className="activity-item">
                  <div className="activity-icon">🔐</div>
                  <div className="activity-details">
                    <p>Password updated successfully</p>
                    <span className="activity-time">2 hours ago</span>
                  </div>
                </div>
                <div className="activity-item">
                  <div className="activity-icon">📦</div>
                  <div className="activity-details">
                    <p>Order #12345 placed</p>
                    <span className="activity-time">1 day ago</span>
                  </div>
                </div>
                <div className="activity-item">
                  <div className="activity-icon">📱</div>
                  <div className="activity-details">
                    <p>Logged in from new device</p>
                    <span className="activity-time">3 days ago</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "orders" && (
            <div className="tab-content">
              <div className="orders-header">
                <h2>My Orders</h2>
                <button onClick={fetchOrders} className="refresh-btn" disabled={isLoading}>
                  {isLoading ? "Refreshing..." : "Refresh"}
                </button>
              </div>
              
              {isLoading && <div className="loading">Loading orders...</div>}
              {error && <p className="error-message">{error}</p>}
              
              {orders.length === 0 && !isLoading ? (
                <div className="no-orders">
                  <h3>No orders yet</h3>
                  <p>Your orders will appear here once you make a purchase.</p>
                </div>
              ) : (
                <div className="orders-grid">
                  {orders.map((order) => (
                    <div key={order.id} className="order-card">
                      <div className="order-header">
                        <div className="order-info">
                          <h3>Order #{order.id}</h3>
                          <span className="order-date">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <span className={`order-status ${order.status}`}>
                          {order.status}
                        </span>
                      </div>
                      
                      <div className="order-items">
                        <h4>Items ({order.items.length})</h4>
                        <ul>
                          {order.items.map((item) => (
                            <li key={item.id} className="order-item">
                              <span className="item-name">{item.product.name}</span>
                              <span className="item-quantity">× {item.quantity}</span>
                              <span className="item-price">₹{item.totalPrice}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      
                      <div className="order-footer">
                        <div className="order-total">
                          <strong>Total: ₹{order.totalPrice}</strong>
                        </div>
                        <button className="order-action-btn">
                          View Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;