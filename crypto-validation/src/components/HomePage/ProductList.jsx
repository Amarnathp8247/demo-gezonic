import { useState, useEffect } from "react";
import apiClient from "../../api/apiClient";
import {
  sessionKeys,
  decryptAES,
  decryptAESKey,
} from "../../crypto/crypto.helper";
import "./ProductList.css";

export default function ProductList() {
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sortBy, setSortBy] = useState("name");
  const [filterPlatform, setFilterPlatform] = useState("all");

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setIsLoading(true);

        const response = await apiClient.get("/products/list", {
          withCredentials: true,
        });
        const data = response.data;

        // Handle encrypted response
        if (
          data?.encrypted &&
          data.ciphertext &&
          data.iv &&
          data.encryptedKey
        ) {
          if (!sessionKeys.privateKey) throw new Error("Private key missing.");

          // Decrypt AES key
          sessionKeys.aesKey = await decryptAESKey(
            data.encryptedKey,
            sessionKeys.privateKey
          );

          // Decrypt actual payload
          const decryptedData = await decryptAES(
            data.ciphertext,
            sessionKeys.aesKey,
            data.iv
          );

          // Set products from decrypted object
          setProducts(decryptedData.products || []);
        }
        // Handle plain JSON response
        else if (Array.isArray(data)) {
          setProducts(data);
        } else if (data.products && Array.isArray(data.products)) {
          setProducts(data.products);
        } else {
          console.warn("Unexpected server response format:", data);
          setProducts([]);
        }

        setIsLoading(false);
      } catch (err) {
        console.error("Error fetching products:", err);
        setError(err.message || "Failed to load products");
        setIsLoading(false);
      }
    };

    fetchProducts();
  }, []);

  console.log(products);

  // Get unique platforms for filter
  const platforms = [...new Set(products.map((product) => product.platform))];

  // Filter and sort products
  const filteredProducts = products
    .filter(
      (product) =>
        filterPlatform === "all" || product.platform === filterPlatform
    )
    .sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "price") return a.price - b.price;
      return 0;
    });

  if (isLoading) {
    return (
      <div className="product-list-page">
        <div className="container">
          <div className="loading-spinner">
            <div className="spinner"></div>
            <p>Loading products...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="product-list-page">
        <div className="container">
          <div className="error-message">
            <h2>Oops! Something went wrong</h2>
            <p>{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="retry-btn"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="product-list-page">
      <div className="container">
        <div className="page-header">
          <h1>Our Products</h1>
          <p>Discover our amazing collection of digital products</p>
        </div>

        {products.length > 0 && (
          <div className="filters-container">
            <div className="filter-group">
              <label htmlFor="sort">Sort by:</label>
              <select
                id="sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="filter-select"
              >
                <option value="name">Name</option>
                <option value="price">Price</option>
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="platform">Platform:</label>
              <select
                id="platform"
                value={filterPlatform}
                onChange={(e) => setFilterPlatform(e.target.value)}
                className="filter-select"
              >
                <option value="all">All Platforms</option>
                {platforms.map((platform) => (
                  <option key={platform} value={platform}>
                    {platform}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="no-products">
            <h2>No products found</h2>
            <p>
              Try adjusting your filters or check back later for new products.
            </p>
          </div>
        ) : (
          <div className="products-grid">
            {filteredProducts.map((product) => (
              <div key={product.id} className="product-card">
                <div className="product-image">
                  <div className="platform-badge">{product.platform}</div>
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="product-img"
                      onError={(e) => {
                        e.target.style.display = "none";
                        e.target.nextSibling.style.display = "flex";
                      }}
                    />
                  ) : null}
                  <div className="image-placeholder">
                    {product.name.charAt(0)}
                  </div>
                </div>

                <div className="product-info">
                  <h3 className="product-name">{product.name}</h3>
                  <p className="product-description">
                    {product.description ||
                      "High-quality digital product with great features."}
                  </p>

                  <div className="product-meta">
                    <div className="product-price">
                      {product.currency} {product.price.toFixed(2)}
                    </div>
                    <div
                      className={`stock-status ${
                        product.stock > 0 ? "in-stock" : "out-of-stock"
                      }`}
                    >
                      {product.stock > 0
                        ? `${product.stock} in stock`
                        : "Out of stock"}
                    </div>
                  </div>

                  <div className="product-actions">
                    <button className="add-to-cart-btn">Add to Cart</button>
                    <button className="view-details-btn">Details</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
