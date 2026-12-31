CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS ItemsForSale (
  itemId INT AUTO_INCREMENT PRIMARY KEY,
  userId INT NOT NULL,
  itemName VARCHAR(100) NOT NULL,
  category VARCHAR(35) NOT NULL,
  price DECIMAL(10,2) NOT NULL CHECK (price >= 0),
  location VARCHAR(254) NOT NULL,
  status VARCHAR(35) NOT NULL DEFAULT 'Available',
  description VARCHAR(500) NOT NULL,
  INDEX (category),
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Wishlist (
  userId INT NOT NULL,
  itemId INT NOT NULL,
  savedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (userId, itemId),
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (itemId) REFERENCES ItemsForSale(itemId) ON DELETE CASCADE
);

-- The search service reads items through this view.
CREATE OR REPLACE VIEW Buy AS
SELECT itemId, userId, itemName, category, price, location, status, description
FROM ItemsForSale;
