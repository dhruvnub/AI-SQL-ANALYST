import { RawParsedTable } from './dataTypes';

// Seeded pseudo-random number generator for reproducible demo data
function createSeededRandom(seed: number) {
  let s = seed;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function generateDemoDataset(): RawParsedTable[] {
  const random = createSeededRandom(42);

  const cities = ['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Pune', 'Chennai', 'Kolkata'];
  const segments = ['Consumer', 'SMB', 'Enterprise'];
  const categories = ['Electronics', 'Fashion', 'Home & Kitchen', 'Audio', 'Fitness'];
  const paymentMethods = ['UPI', 'Credit Card', 'NetBanking', 'Debit Card', 'COD'];
  const orderStatuses = ['Delivered', 'Delivered', 'Delivered', 'Delivered', 'Shipped', 'Processing', 'Cancelled'];

  const productTemplates: { name: string; category: string; basePrice: number; baseCost: number }[] = [
    // Electronics
    { name: 'UltraHD 4K Smart Monitor 27"', category: 'Electronics', basePrice: 28999, baseCost: 18000 },
    { name: 'Mechanical RGB Gaming Keyboard', category: 'Electronics', basePrice: 5499, baseCost: 2800 },
    { name: 'Precision Ergonomic Wireless Mouse', category: 'Electronics', basePrice: 3299, baseCost: 1600 },
    { name: 'USB-C Multiport Hub 8-in-1', category: 'Electronics', basePrice: 2499, baseCost: 1100 },
    { name: 'Fast Charging Power Bank 20000mAh', category: 'Electronics', basePrice: 1999, baseCost: 950 },
    { name: 'Dual Monitor Arm Mount', category: 'Electronics', basePrice: 3999, baseCost: 2000 },
    { name: 'High-Speed Wi-Fi 6 Router', category: 'Electronics', basePrice: 4899, baseCost: 2600 },
    { name: '1080p Streamer Webcam with Ring Light', category: 'Electronics', basePrice: 4299, baseCost: 2100 },

    // Audio
    { name: 'Active Noise Cancelling Wireless Headphones', category: 'Audio', basePrice: 14999, baseCost: 8200 },
    { name: 'True Wireless Studio Earbuds', category: 'Audio', basePrice: 6999, baseCost: 3400 },
    { name: 'Portable Waterproof Bluetooth Speaker', category: 'Audio', basePrice: 3499, baseCost: 1700 },
    { name: 'Studio Condenser Podcast Microphone', category: 'Audio', basePrice: 8499, baseCost: 4500 },
    { name: 'Soundbar with Wireless Subwoofer', category: 'Audio', basePrice: 16999, baseCost: 9800 },
    { name: 'Over-Ear Reference Studio Monitors', category: 'Audio', basePrice: 11999, baseCost: 6500 },
    { name: 'Hi-Res Lossless Audio DAC & Amplifier', category: 'Audio', basePrice: 9499, baseCost: 4800 },

    // Fitness
    { name: 'Smart Fitness Tracker with SpO2', category: 'Fitness', basePrice: 3999, baseCost: 1900 },
    { name: 'Adjustable Dumbbell Set (20kg)', category: 'Fitness', basePrice: 7999, baseCost: 4200 },
    { name: 'High-Density Non-Slip Yoga Mat', category: 'Fitness', basePrice: 1499, baseCost: 600 },
    { name: 'Deep Tissue Percussion Muscle Massage Gun', category: 'Fitness', basePrice: 5999, baseCost: 2900 },
    { name: 'Stainless Steel Insulated Hydro Bottle 1L', category: 'Fitness', basePrice: 1199, baseCost: 450 },
    { name: 'Speed Jump Rope with Ball Bearings', category: 'Fitness', basePrice: 699, baseCost: 220 },
    { name: 'Resistance Band Workout Set', category: 'Fitness', basePrice: 1299, baseCost: 480 },
    { name: 'Anodized Aluminum Push-Up Grips', category: 'Fitness', basePrice: 1599, baseCost: 550 },

    // Fashion
    { name: 'Premium Cotton Oxford Button-Down Shirt', category: 'Fashion', basePrice: 2299, baseCost: 900 },
    { name: 'Slim Fit Stretch Denim Jeans', category: 'Fashion', basePrice: 2799, baseCost: 1100 },
    { name: 'Lightweight Breathable Running Shoes', category: 'Fashion', basePrice: 4599, baseCost: 2100 },
    { name: 'Classic Leather Minimalist Wallet', category: 'Fashion', basePrice: 1499, baseCost: 550 },
    { name: 'Water-Resistant Commuter Backpack 25L', category: 'Fashion', basePrice: 3299, baseCost: 1400 },
    { name: 'Polarized Aviator Sunglasses', category: 'Fashion', basePrice: 2199, baseCost: 800 },
    { name: 'Merino Wool Knit Beanie', category: 'Fashion', basePrice: 999, baseCost: 350 },
    { name: 'Chronograph Minimalist Wristwatch', category: 'Fashion', basePrice: 7499, baseCost: 3600 },

    // Home & Kitchen
    { name: 'Programmable Espresso & Coffee Machine', category: 'Home & Kitchen', basePrice: 18999, baseCost: 10500 },
    { name: 'Digital Touchscreen Air Fryer 5.5L', category: 'Home & Kitchen', basePrice: 6499, baseCost: 3300 },
    { name: 'Cast Iron Dutch Oven 4.5Qt', category: 'Home & Kitchen', basePrice: 4299, baseCost: 2100 },
    { name: 'Smart Aroma Diffuser & Humidifier', category: 'Home & Kitchen', basePrice: 2199, baseCost: 950 },
    { name: 'Chef Damascus Steel Santoku Knife', category: 'Home & Kitchen', basePrice: 3199, baseCost: 1300 },
    { name: 'Electric Gooseneck Temperature Kettle', category: 'Home & Kitchen', basePrice: 3799, baseCost: 1800 },
    { name: 'Cordless Rechargeable Hand Vacuum', category: 'Home & Kitchen', basePrice: 4999, baseCost: 2400 },
    { name: 'Memory Foam Contour Pillow', category: 'Home & Kitchen', basePrice: 1899, baseCost: 750 },
    { name: 'Stainless Steel Digital Kitchen Scale', category: 'Home & Kitchen', basePrice: 1299, baseCost: 400 },
  ];

  // 1. Generate Products (40 products)
  const products: Record<string, any>[] = productTemplates.map((p, idx) => {
    const productId = idx + 1;
    // Few low stock items for low inventory questions
    const isLowStock = idx === 3 || idx === 12 || idx === 25;
    const stockQuantity = isLowStock
      ? Math.floor(random() * 8) + 1 // 1 to 8 units
      : Math.floor(random() * 120) + 20; // 20 to 140 units
    const rating = Math.round((3.8 + random() * 1.2) * 10) / 10;

    return {
      product_id: productId,
      product_name: p.name,
      category: p.category,
      price_inr: p.basePrice,
      cost_inr: p.baseCost,
      stock_quantity: stockQuantity,
      rating,
    };
  });

  // 2. Generate Customers (100 customers)
  const firstNames = [
    'Aarav', 'Vihaan', 'Aditya', 'Rohan', 'Kabir', 'Ananya', 'Diya', 'Isha', 'Pooja', 'Sneha',
    'Arjun', 'Siddharth', 'Varun', 'Nikhil', 'Dev', 'Meera', 'Riya', 'Tanvi', 'Kavya', 'Neha',
    'Karan', 'Rahul', 'Vikram', 'Manish', 'Amit', 'Shreya', 'Anushka', 'Divya', 'Priyanka', 'Sunita',
  ];
  const lastNames = [
    'Sharma', 'Verma', 'Patel', 'Reddy', 'Mehta', 'Nair', 'Iyer', 'Chatterjee', 'Gupta', 'Singh',
    'Kumar', 'Joshi', 'Chopra', 'Malhotra', 'Deshmukh', 'Kulkarni', 'Banerjee', 'Rao', 'Bose', 'Menon',
  ];

  const customers: Record<string, any>[] = [];
  for (let i = 1; i <= 100; i++) {
    const fn = firstNames[Math.floor(random() * firstNames.length)];
    const ln = lastNames[Math.floor(random() * lastNames.length)];
    const city = cities[Math.floor(random() * cities.length)];
    const segment = segments[Math.floor(random() * segments.length)];
    
    // Dates between 2024-01-01 and 2025-06-30
    const signupMonth = Math.floor(random() * 18);
    const signupDate = new Date(2024, signupMonth, Math.floor(random() * 28) + 1);
    const signupDateStr = signupDate.toISOString().split('T')[0];

    customers.push({
      customer_id: i,
      name: `${fn} ${ln}`,
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}${i}@example.com`,
      city,
      segment,
      signup_date: signupDateStr,
      total_orders_count: 0, // updated after orders generation
    });
  }

  // 3. Generate Orders (680 orders spanning 2024 to 2026)
  const orders: Record<string, any>[] = [];
  const orderItems: Record<string, any>[] = [];
  const payments: Record<string, any>[] = [];

  let itemIdCounter = 1;
  let paymentIdCounter = 1;

  // City weights for realistic distribution (Mumbai & Bangalore highest)
  const cityWeights: Record<string, number> = {
    Mumbai: 0.28,
    Bangalore: 0.24,
    Delhi: 0.18,
    Hyderabad: 0.12,
    Pune: 0.08,
    Chennai: 0.06,
    Kolkata: 0.04,
  };

  const weightedCities: string[] = [];
  for (const [city, weight] of Object.entries(cityWeights)) {
    const count = Math.round(weight * 100);
    for (let k = 0; k < count; k++) weightedCities.push(city);
  }

  const customerOrderCounts: Record<number, number> = {};

  const totalOrdersToGenerate = 680;
  for (let orderId = 1; orderId <= totalOrdersToGenerate; orderId++) {
    // Select customer (weighted towards repeat customers)
    let customerId = Math.floor(random() * 100) + 1;
    if (random() > 0.4 && orderId > 100) {
      // Repeat customer from top 30
      customerId = Math.floor(random() * 30) + 1;
    }
    customerOrderCounts[customerId] = (customerOrderCounts[customerId] || 0) + 1;

    const customer = customers[customerId - 1];
    // City usually matches customer city, 10% chance of alternative delivery city
    const shippingCity = random() < 0.9 ? customer.city : weightedCities[Math.floor(random() * weightedCities.length)];

    // Dates spanning 2024-01-01 to 2026-03-15
    // 2024: 40%, 2025: 50%, 2026 Q1: 10%
    const yearRoll = random();
    let year = 2024;
    let month = Math.floor(random() * 12);
    if (yearRoll > 0.9) {
      year = 2026;
      month = Math.floor(random() * 3);
    } else if (yearRoll > 0.4) {
      year = 2025;
      month = Math.floor(random() * 12);
    }
    const day = Math.floor(random() * 28) + 1;
    const orderDate = new Date(year, month, day);
    const orderDateStr = orderDate.toISOString().split('T')[0];

    // Order status: ~8% cancelled, ~75% delivered
    const statusRoll = random();
    let status = 'Delivered';
    if (statusRoll < 0.08) {
      status = 'Cancelled';
    } else if (statusRoll < 0.14) {
      status = 'Shipped';
    } else if (statusRoll < 0.18) {
      status = 'Processing';
    }

    // Number of line items (1 to 4 items)
    const numItems = Math.floor(random() * 4) + 1;
    let orderSubtotal = 0;
    const pickedProducts = new Set<number>();

    for (let it = 0; it < numItems; it++) {
      let productIdx = Math.floor(random() * products.length);
      while (pickedProducts.has(productIdx)) {
        productIdx = Math.floor(random() * products.length);
      }
      pickedProducts.add(productIdx);

      const product = products[productIdx];
      const quantity = Math.floor(random() * 3) + 1;
      const unitPrice = product.price_inr;
      const totalItemPrice = unitPrice * quantity;
      orderSubtotal += totalItemPrice;

      orderItems.push({
        item_id: itemIdCounter++,
        order_id: orderId,
        product_id: product.product_id,
        quantity,
        unit_price: unitPrice,
        total_item_price: totalItemPrice,
      });
    }

    // Discount: 0 to 10%
    const discountAmount = random() > 0.6 ? Math.round(orderSubtotal * (random() * 0.1)) : 0;
    const totalAmount = orderSubtotal - discountAmount;

    orders.push({
      order_id: orderId,
      customer_id: customerId,
      order_date: orderDateStr,
      total_amount: totalAmount,
      shipping_city: shippingCity,
      status,
      discount_amount: discountAmount,
    });

    // Payment record
    const paymentMethod = paymentMethods[Math.floor(random() * paymentMethods.length)];
    let paymentStatus = 'Success';
    if (status === 'Cancelled') {
      paymentStatus = random() > 0.5 ? 'Refunded' : 'Failed';
    }

    payments.push({
      payment_id: paymentIdCounter++,
      order_id: orderId,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      payment_date: orderDateStr,
      amount: totalAmount,
    });
  }

  // Update customer total orders count
  customers.forEach((c) => {
    c.total_orders_count = customerOrderCounts[c.customer_id] || 0;
  });

  return [
    {
      name: 'customers',
      fileName: 'customers.csv',
      headers: ['customer_id', 'name', 'email', 'city', 'segment', 'signup_date', 'total_orders_count'],
      rows: customers,
    },
    {
      name: 'products',
      fileName: 'products.csv',
      headers: ['product_id', 'product_name', 'category', 'price_inr', 'cost_inr', 'stock_quantity', 'rating'],
      rows: products,
    },
    {
      name: 'orders',
      fileName: 'orders.csv',
      headers: ['order_id', 'customer_id', 'order_date', 'total_amount', 'shipping_city', 'status', 'discount_amount'],
      rows: orders,
    },
    {
      name: 'order_items',
      fileName: 'order_items.csv',
      headers: ['item_id', 'order_id', 'product_id', 'quantity', 'unit_price', 'total_item_price'],
      rows: orderItems,
    },
    {
      name: 'payments',
      fileName: 'payments.csv',
      headers: ['payment_id', 'order_id', 'payment_method', 'payment_status', 'payment_date', 'amount'],
      rows: payments,
    },
  ];
}
