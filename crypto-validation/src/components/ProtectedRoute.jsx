import { Navigate } from "react-router-dom";
import { useState, useEffect } from "react";
import apiClient from "../api/apiClient";
import {
  sessionKeys,
  decryptAES,
  decryptAESKey,
  loadKeyPair,
  generateKeyPair,
} from "../crypto/crypto.helper";

function ProtectedRoute({ children }) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        // 1️⃣ Ensure RSA keys exist
        if (!sessionKeys.privateKey) {
          let keys = await loadKeyPair();
          if (!keys) {
            console.warn("❌ No RSA keys found, generating new key pair");
            keys = await generateKeyPair();
          }
        }

        // 2️⃣ Call /auth/me
        const res = await apiClient.get("/auth/me", { withCredentials: true });
        const encrypted = res.data;

        if (!encrypted?.encryptedKey || !encrypted?.ciphertext || !encrypted?.iv) {
          console.warn("❌ /auth/me response missing encrypted payload");
          setAuthenticated(false);
          return;
        }

        // 3️⃣ Decrypt AES key
        sessionKeys.aesKey = await decryptAESKey(
          encrypted.encryptedKey,
          sessionKeys.privateKey
        );

        // 4️⃣ Decrypt payload
        let decryptedData;
        try {
          decryptedData = await decryptAES(
            encrypted.ciphertext,
            sessionKeys.aesKey,
            encrypted.iv
          );
        } catch (err) {
          console.error("❌ Failed to decrypt AES payload:", err);
          setAuthenticated(false);
          return;
        }

        // 5️⃣ Validate user data
        if (decryptedData?.user) {
          setAuthenticated(true);
        } else {
          setAuthenticated(false);
        }
      } catch (err) {
        console.error("❌ ProtectedRoute auth check failed:", err);
        setAuthenticated(false);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  if (loading) return <div>Loading...</div>;
  if (!authenticated) return <Navigate to="/login" replace />;
  return children;
}

export default ProtectedRoute;
