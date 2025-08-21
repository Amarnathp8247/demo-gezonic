import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import apiClient from "../../api/apiClient.js";
import {
  generateKeyPair,
  exportPublicKey,
  decryptAESKey,
  decryptAES,
  sessionKeys,
  base64ToUint8Array,
} from "../../crypto/crypto.helper.js";
import "./LoginForm.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [keysReady, setKeysReady] = useState(false);
  const navigate = useNavigate();
  const googleButtonRef = useRef(null);

  // --- Generate RSA key pair ---
  useEffect(() => {
    const initKeys = async () => {
      try {
        if (!sessionKeys.privateKey || !sessionKeys.publicKey) {
          const keyPair = await generateKeyPair();
          sessionKeys.privateKey = keyPair.privateKey;
          sessionKeys.publicKey = keyPair.publicKey;
          console.log("🔑 RSA keys generated");
        }
        setKeysReady(true);
      } catch (err) {
        console.error("❌ Error generating keys:", err);
      }
    };
    initKeys();
  }, []);

  // --- Initialize Google button after keys are ready ---
  useEffect(() => {
    if (!keysReady) return;

    const loadGoogleButton = () => {
      if (!window.google) {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = () => renderGoogleButton();
        document.head.appendChild(script);
      } else {
        renderGoogleButton();
      }
    };

    const renderGoogleButton = () => {
      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        callback: handleGoogleLoginCallback,
      });

      if (googleButtonRef.current) {
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          theme: "outline",
          size: "large",
          width: "100%",
        });
      }

      // Optional: show One-Tap prompt
      // window.google.accounts.id.prompt();
    };

    loadGoogleButton();
  }, [keysReady]);

  // --- Google login callback ---
  const handleGoogleLoginCallback = async (response) => {
    if (!response.credential) {
      return alert("Google login failed: No credential returned");
    }

    await handleGoogleLogin(response.credential);
  };

  // --- Handle Google login ---
  const handleGoogleLogin = async (idToken) => {
    if (!keysReady) return alert("Keys are not ready yet.");

    try {
      const publicKeyPem = await exportPublicKey(sessionKeys.publicKey);

      const res = await apiClient.post(
        "/auth/google",
        { idToken, clientPublicKey: publicKeyPem },
        { withCredentials: true }
      );

      const encrypted = res.data;

      if (!encrypted?.encryptedKey || !encrypted?.ciphertext || !encrypted?.iv) {
        throw new Error("Invalid encrypted response from server (/auth/google)");
      }

      sessionKeys.aesKey = await decryptAESKey(
        encrypted.encryptedKey,
        sessionKeys.privateKey
      );

      const decryptedData = await decryptAES(
        base64ToUint8Array(encrypted.ciphertext),
        sessionKeys.aesKey,
        base64ToUint8Array(encrypted.iv)
      );

      if (!decryptedData?.success) {
        return alert("Google login failed!");
      }

      navigate("/dashboard");
    } catch (err) {
      console.error("❌ Google login failed:", err);
      alert("Google login failed!");
    }
  };

  // --- Handle email/password login ---
  const handleLogin = async (e) => {
    e.preventDefault();
    if (!keysReady) return alert("Keys are not ready yet.");

    setIsLoading(true);

    try {
      const publicKeyPem = await exportPublicKey(sessionKeys.publicKey);

      const res = await apiClient.post(
        "/auth/login",
        { email, password, clientPublicKey: publicKeyPem },
        { withCredentials: true }
      );

      const encrypted = res.data;

      if (!encrypted?.encryptedKey || !encrypted?.ciphertext || !encrypted?.iv) {
        throw new Error("Invalid encrypted response from server (/auth/login)");
      }

      sessionKeys.aesKey = await decryptAESKey(
        encrypted.encryptedKey,
        sessionKeys.privateKey
      );

      const decryptedData = await decryptAES(
        base64ToUint8Array(encrypted.ciphertext),
        sessionKeys.aesKey,
        base64ToUint8Array(encrypted.iv)
      );

      if (!decryptedData?.success) {
        alert("Login failed! Invalid credentials.");
        return;
      }

      navigate("/dashboard");
    } catch (err) {
      console.error("❌ Login failed:", err);
      alert("Login failed! Please check your credentials.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <form className="auth-form" onSubmit={handleLogin}>
        <h2>Login to Your Account</h2>

        <div className="form-group">
          <label htmlFor="email">Email</label>
          <input
            type="email"
            id="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            type="password"
            id="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit" className="btn" disabled={!keysReady || isLoading}>
          {isLoading ? "Logging in..." : "Login"}
        </button>

        <div className="auth-divider">
          <span>Or continue with</span>
        </div>

        <div
          ref={googleButtonRef}
          className="google-button-container"
          style={{ display: "flex", justifyContent: "center", marginBottom: "15px" }}
        ></div>

        <p style={{ textAlign: "center", marginTop: "20px" }}>
          Don't have an account?{" "}
          <a href="/register" style={{ color: "#667eea" }}>
            Register here
          </a>
        </p>
      </form>
    </div>
  );
}
