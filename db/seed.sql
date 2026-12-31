-- Demo data. Both users have the password "demo-password".
INSERT INTO users (id, username, password) VALUES
  (1, 'demo_seller', '$2b$10$84HaX22vVNFCAlVqZ4yfMeTB93NdsjFsZzWBM5YvpeAlzdHpTjTW.'),
  (2, 'demo_buyer', '$2b$10$84HaX22vVNFCAlVqZ4yfMeTB93NdsjFsZzWBM5YvpeAlzdHpTjTW.');

INSERT INTO ItemsForSale (userId, itemName, category, price, location, status, description) VALUES
  (1, 'Laptop', 'Electronics', 450.00, 'Portland, OR', 'Available', '13-inch laptop with charger.'),
  (1, 'Desk lamp', 'Furniture', 18.50, 'Portland, OR', 'Available', 'Adjustable LED lamp.'),
  (1, 'Acoustic guitar', 'Music', 120.00, 'Salem, OR', 'Available', 'Six strings and a soft case.'),
  (1, 'Office chair', 'Furniture', 65.00, 'Salem, OR', 'Sold', 'Black mesh chair.'),
  (2, 'Headphones', 'Electronics', 40.00, 'Corvallis, OR', 'Available', 'Over-ear, wired.'),
  (2, 'Bookshelf', 'Furniture', 35.00, 'Corvallis, OR', 'Available', 'Five shelves, some wear.'),
  (2, 'Keyboard piano', 'Music', 95.00, 'Eugene, OR', 'Available', '61 keys with a stand.'),
  (2, 'Monitor', 'Electronics', 80.00, 'Eugene, OR', 'Available', '24-inch, HDMI cable included.');
