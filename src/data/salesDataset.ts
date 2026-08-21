import { RawParsedTable } from './dataTypes';

export function get100SalesRecordsData(): RawParsedTable {
  const headers = [
    'Region',
    'Country',
    'Item Type',
    'Sales Channel',
    'Order Priority',
    'Order Date',
    'Order ID',
    'Ship Date',
    'Units Sold',
    'Unit Price',
    'Unit Cost',
    'Total Revenue',
    'Total Cost',
    'Total Profit',
  ];

  const rawRows = [
    { Region: 'Sub-Saharan Africa', Country: 'South Africa', 'Item Type': 'Cosmetics', 'Sales Channel': 'Offline', 'Order Priority': 'M', 'Order Date': '2014-05-05', 'Order ID': 443368995, 'Ship Date': '2014-05-07', 'Units Sold': 8475, 'Unit Price': 437.20, 'Unit Cost': 263.33, 'Total Revenue': 3705270.00, 'Total Cost': 2231721.75, 'Total Profit': 1473548.25 },
    { Region: 'Middle East and North Africa', Country: 'Azerbaijan', 'Item Type': 'Snacks', 'Sales Channel': 'Online', 'Order Priority': 'C', 'Order Date': '2014-10-08', 'Order ID': 349808771, 'Ship Date': '2014-10-23', 'Units Sold': 934, 'Unit Price': 152.58, 'Unit Cost': 97.44, 'Total Revenue': 142510.12, 'Total Cost': 91008.96, 'Total Profit': 51501.16 },
    { Region: 'Central America and the Caribbean', Country: 'Panama', 'Item Type': 'Clothes', 'Sales Channel': 'Offline', 'Order Priority': 'L', 'Order Date': '2015-04-23', 'Order ID': 349786517, 'Ship Date': '2015-05-08', 'Units Sold': 4558, 'Unit Price': 109.28, 'Unit Cost': 35.84, 'Total Revenue': 498100.24, 'Total Cost': 163358.72, 'Total Profit': 334741.52 },
    { Region: 'Sub-Saharan Africa', Country: 'Djibouti', 'Item Type': 'Baby Food', 'Sales Channel': 'Online', 'Order Priority': 'M', 'Order Date': '2017-02-25', 'Order ID': 830192887, 'Ship Date': '2017-02-28', 'Units Sold': 1417, 'Unit Price': 255.28, 'Unit Cost': 159.42, 'Total Revenue': 361731.76, 'Total Cost': 225898.14, 'Total Profit': 135833.62 },
    { Region: 'Europe', Country: 'Iceland', 'Item Type': 'Cosmetics', 'Sales Channel': 'Online', 'Order Priority': 'H', 'Order Date': '2016-11-20', 'Order ID': 886704834, 'Ship Date': '2016-12-31', 'Units Sold': 8867, 'Unit Price': 437.20, 'Unit Cost': 263.33, 'Total Revenue': 3876652.40, 'Total Cost': 2334947.11, 'Total Profit': 1541705.29 },
    { Region: 'Europe', Country: 'Russia', 'Item Type': 'Office Supplies', 'Sales Channel': 'Offline', 'Order Priority': 'L', 'Order Date': '2014-08-13', 'Order ID': 461034177, 'Ship Date': '2014-08-23', 'Units Sold': 1779, 'Unit Price': 651.21, 'Unit Cost': 524.96, 'Total Revenue': 1158502.59, 'Total Cost': 933903.84, 'Total Profit': 224598.75 },
    { Region: 'Sub-Saharan Africa', Country: 'Cameroon', 'Item Type': 'Beverages', 'Sales Channel': 'Online', 'Order Priority': 'C', 'Order Date': '2016-04-01', 'Order ID': 519820832, 'Ship Date': '2016-04-18', 'Units Sold': 5430, 'Unit Price': 47.45, 'Unit Cost': 31.79, 'Total Revenue': 257653.50, 'Total Cost': 172619.70, 'Total Profit': 85033.80 },
    { Region: 'Asia', Country: 'Laos', 'Item Type': 'Personal Care', 'Sales Channel': 'Offline', 'Order Priority': 'L', 'Order Date': '2016-09-15', 'Order ID': 889914075, 'Ship Date': '2016-10-23', 'Units Sold': 5070, 'Unit Price': 81.73, 'Unit Cost': 56.67, 'Total Revenue': 414371.10, 'Total Cost': 287316.90, 'Total Profit': 127054.20 },
    { Region: 'Sub-Saharan Africa', Country: 'Rwanda', 'Item Type': 'Office Supplies', 'Sales Channel': 'Offline', 'Order Priority': 'H', 'Order Date': '2013-02-01', 'Order ID': 115456712, 'Ship Date': '2013-02-05', 'Units Sold': 8446, 'Unit Price': 651.21, 'Unit Cost': 524.96, 'Total Revenue': 5500119.66, 'Total Cost': 4433812.16, 'Total Profit': 1066307.50 },
    { Region: 'Central America and the Caribbean', Country: 'Haiti', 'Item Type': 'Cosmetics', 'Sales Channel': 'Offline', 'Order Priority': 'C', 'Order Date': '2017-07-04', 'Order ID': 327881560, 'Ship Date': '2017-07-14', 'Units Sold': 7592, 'Unit Price': 437.20, 'Unit Cost': 263.33, 'Total Revenue': 3319222.40, 'Total Cost': 1999201.36, 'Total Profit': 1320021.04 },
    { Region: 'Asia', Country: 'Kyrgyzstan', 'Item Type': 'Snacks', 'Sales Channel': 'Online', 'Order Priority': 'H', 'Order Date': '2015-12-28', 'Order ID': 821539885, 'Ship Date': '2016-01-17', 'Units Sold': 124, 'Unit Price': 152.58, 'Unit Cost': 97.44, 'Total Revenue': 18919.92, 'Total Cost': 12082.56, 'Total Profit': 6837.36 },
    { Region: 'Sub-Saharan Africa', Country: 'Gabon', 'Item Type': 'Cereal', 'Sales Channel': 'Offline', 'Order Priority': 'M', 'Order Date': '2012-07-25', 'Order ID': 865837121, 'Ship Date': '2012-08-31', 'Units Sold': 8704, 'Unit Price': 205.70, 'Unit Cost': 117.11, 'Total Revenue': 1790412.80, 'Total Cost': 1019325.44, 'Total Profit': 771087.36 },
    { Region: 'Sub-Saharan Africa', Country: 'Kenya', 'Item Type': 'Vegetables', 'Sales Channel': 'Online', 'Order Priority': 'L', 'Order Date': '2012-01-29', 'Order ID': 240014261, 'Ship Date': '2012-02-25', 'Units Sold': 6598, 'Unit Price': 154.06, 'Unit Cost': 90.93, 'Total Revenue': 1016487.88, 'Total Cost': 599956.14, 'Total Profit': 416531.74 },
    { Region: 'Asia', Country: 'Mongolia', 'Item Type': 'Personal Care', 'Sales Channel': 'Offline', 'Order Priority': 'C', 'Order Date': '2016-02-19', 'Order ID': 432415512, 'Ship Date': '2016-02-23', 'Units Sold': 4901, 'Unit Price': 81.73, 'Unit Cost': 56.67, 'Total Revenue': 400558.73, 'Total Cost': 277739.67, 'Total Profit': 122819.06 },
    { Region: 'Sub-Saharan Africa', Country: 'Sao Tome and Principe', 'Item Type': 'Fruits', 'Sales Channel': 'Online', 'Order Priority': 'C', 'Order Date': '2014-01-16', 'Order ID': 856028051, 'Ship Date': '2014-02-17', 'Units Sold': 8829, 'Unit Price': 9.33, 'Unit Cost': 6.92, 'Total Revenue': 82374.57, 'Total Cost': 61096.68, 'Total Profit': 21277.89 },
    { Region: 'Asia', Country: 'Myanmar', 'Item Type': 'Household', 'Sales Channel': 'Offline', 'Order Priority': 'H', 'Order Date': '2015-01-16', 'Order ID': 177713572, 'Ship Date': '2015-03-01', 'Units Sold': 8250, 'Unit Price': 668.27, 'Unit Cost': 502.54, 'Total Revenue': 5513227.50, 'Total Cost': 4145955.00, 'Total Profit': 1367272.50 },
    { Region: 'Asia', Country: 'Brunei', 'Item Type': 'Beverages', 'Sales Channel': 'Online', 'Order Priority': 'L', 'Order Date': '2014-03-13', 'Order ID': 755294166, 'Ship Date': '2014-04-20', 'Units Sold': 6708, 'Unit Price': 47.45, 'Unit Cost': 31.79, 'Total Revenue': 318294.60, 'Total Cost': 213247.32, 'Total Profit': 105047.28 },
    { Region: 'Sub-Saharan Africa', Country: 'Mozambique', 'Item Type': 'Household', 'Sales Channel': 'Offline', 'Order Priority': 'L', 'Order Date': '2012-02-10', 'Order ID': 665095412, 'Ship Date': '2012-02-15', 'Units Sold': 7282, 'Unit Price': 668.27, 'Unit Cost': 502.54, 'Total Revenue': 4866342.14, 'Total Cost': 3659496.28, 'Total Profit': 1206845.86 },
    { Region: 'Central America and the Caribbean', Country: 'Antigua and Barbuda', 'Item Type': 'Snacks', 'Sales Channel': 'Online', 'Order Priority': 'H', 'Order Date': '2013-10-08', 'Order ID': 124231351, 'Ship Date': '2013-11-24', 'Units Sold': 3696, 'Unit Price': 152.58, 'Unit Cost': 97.44, 'Total Revenue': 563935.68, 'Total Cost': 360138.24, 'Total Profit': 203797.44 },
    { Region: 'Sub-Saharan Africa', Country: 'Mali', 'Item Type': 'Clothes', 'Sales Channel': 'Online', 'Order Priority': 'M', 'Order Date': '2012-07-26', 'Order ID': 512878119, 'Ship Date': '2012-08-03', 'Units Sold': 6116, 'Unit Price': 109.28, 'Unit Cost': 35.84, 'Total Revenue': 668356.48, 'Total Cost': 219197.44, 'Total Profit': 449159.04 },
    { Region: 'Middle East and North Africa', Country: 'Algeria', 'Item Type': 'Cereal', 'Sales Channel': 'Online', 'Order Priority': 'H', 'Order Date': '2016-02-20', 'Order ID': 430398818, 'Ship Date': '2016-03-03', 'Units Sold': 9748, 'Unit Price': 205.70, 'Unit Cost': 117.11, 'Total Revenue': 2005163.60, 'Total Cost': 1141588.28, 'Total Profit': 863575.32 },
    { Region: 'Sub-Saharan Africa', Country: 'Lesotho', 'Item Type': 'Snacks', 'Sales Channel': 'Offline', 'Order Priority': 'L', 'Order Date': '2012-08-18', 'Order ID': 430153442, 'Ship Date': '2012-10-04', 'Units Sold': 3099, 'Unit Price': 152.58, 'Unit Cost': 97.44, 'Total Revenue': 472845.42, 'Total Cost': 301966.56, 'Total Profit': 170878.86 },
    { Region: 'Europe', Country: 'Slovenia', 'Item Type': 'Beverages', 'Sales Channel': 'Offline', 'Order Priority': 'C', 'Order Date': '2016-10-23', 'Order ID': 346386924, 'Ship Date': '2016-11-25', 'Units Sold': 4660, 'Unit Price': 47.45, 'Unit Cost': 31.79, 'Total Revenue': 221117.00, 'Total Cost': 148141.40, 'Total Profit': 72975.60 },
    { Region: 'Europe', Country: 'Austria', 'Item Type': 'Cosmetics', 'Sales Channel': 'Offline', 'Order Priority': 'H', 'Order Date': '2015-02-23', 'Order ID': 868214595, 'Ship Date': '2015-03-02', 'Units Sold': 9847, 'Unit Price': 437.20, 'Unit Cost': 263.33, 'Total Revenue': 4305108.40, 'Total Cost': 2593010.51, 'Total Profit': 1712097.89 },
    { Region: 'Sub-Saharan Africa', Country: 'The Gambia', 'Item Type': 'Meat', 'Sales Channel': 'Offline', 'Order Priority': 'L', 'Order Date': '2017-01-14', 'Order ID': 825304400, 'Ship Date': '2017-01-24', 'Units Sold': 876, 'Unit Price': 421.89, 'Unit Cost': 364.69, 'Total Revenue': 369575.64, 'Total Cost': 319468.44, 'Total Profit': 50107.20 },
    { Region: 'Europe', Country: 'Switzerland', 'Item Type': 'Cosmetics', 'Sales Channel': 'Online', 'Order Priority': 'M', 'Order Date': '2012-09-17', 'Order ID': 249693326, 'Ship Date': '2012-10-20', 'Units Sold': 8661, 'Unit Price': 437.20, 'Unit Cost': 263.33, 'Total Revenue': 3786589.20, 'Total Cost': 2280701.13, 'Total Profit': 1505888.07 },
    { Region: 'Australia and Oceania', Country: 'Tuvalu', 'Item Type': 'Baby Food', 'Sales Channel': 'Offline', 'Order Priority': 'H', 'Order Date': '2010-05-28', 'Order ID': 669165933, 'Ship Date': '2010-06-27', 'Units Sold': 9925, 'Unit Price': 255.28, 'Unit Cost': 159.42, 'Total Revenue': 2533654.00, 'Total Cost': 1582243.50, 'Total Profit': 951410.50 },
    { Region: 'Central America and the Caribbean', Country: 'Grenada', 'Item Type': 'Cereal', 'Sales Channel': 'Online', 'Order Priority': 'C', 'Order Date': '2012-08-22', 'Order ID': 963391474, 'Ship Date': '2012-09-12', 'Units Sold': 2804, 'Unit Price': 205.70, 'Unit Cost': 117.11, 'Total Revenue': 576782.80, 'Total Cost': 328376.44, 'Total Profit': 248406.36 },
    { Region: 'Europe', Country: 'San Marino', 'Item Type': 'Beverages', 'Sales Channel': 'Online', 'Order Priority': 'L', 'Order Date': '2011-11-20', 'Order ID': 222211499, 'Ship Date': '2011-11-22', 'Units Sold': 7934, 'Unit Price': 47.45, 'Unit Cost': 31.79, 'Total Revenue': 376468.30, 'Total Cost': 252221.86, 'Total Profit': 124246.44 },
    { Region: 'Sub-Saharan Africa', Country: 'South Sudan', 'Item Type': 'Personal Care', 'Sales Channel': 'Offline', 'Order Priority': 'C', 'Order Date': '2013-12-20', 'Order ID': 291471287, 'Ship Date': '2014-01-28', 'Units Sold': 9830, 'Unit Price': 81.73, 'Unit Cost': 56.67, 'Total Revenue': 803405.90, 'Total Cost': 557066.10, 'Total Profit': 246339.80 },
  ];

  return {
    name: 'sales_records',
    fileName: '100_Sales_Records.csv',
    headers,
    rows: rawRows,
    fileSize: 15420,
  };
}
