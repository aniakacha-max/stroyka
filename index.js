const inquirer = require('inquirer');
const fs = require('fs');
const path = require('path');

const catalogPath = path.join(__dirname, 'catalog.json');
let catalog;

try {
  const rawData = fs.readFileSync(catalogPath, 'utf-8');
  catalog = JSON.parse(rawData);

  if (!catalog.products || !Array.isArray(catalog.products)) {
    throw new Error('Invalid catalog structure');
  }
} catch (error) {
  console.error('Error loading catalog:', error.message);
  process.exit(1);
}

async function main() {
  console.log('=== Construction Materials Order System ===\n');

  const regions = ['SPB', 'MSK', 'KRD'];
  const { selectedRegion } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedRegion',
      message: 'Select your region:',
      choices: regions
    }
  ]);

  const availableProducts = catalog.products.filter(
    product => product.prices && product.prices[selectedRegion]
  );

  if (availableProducts.length === 0) {
    console.log('No products available for this region.');
    return;
  }

  console.log(`\nAvailable products in ${selectedRegion}:\n`);
  availableProducts.forEach((product, index) => {
    console.log(
      `${index + 1}. ${product.name} (${product.category}) - ${product.prices[selectedRegion]} ₽/${product.unit}`
    );
  });

  const { productChoice } = await inquirer.prompt([
    {
      type: 'number',
      name: 'productChoice',
      message: 'Select product number:',
      validate: (input) => {
        const num = parseInt(input);
        return num >= 1 && num <= availableProducts.length
          ? true
          : `Enter number from 1 to ${availableProducts.length}`;
      }
    }
  ]);

  const selectedProduct = availableProducts[productChoice - 1];

  const { quantity } = await inquirer.prompt([
    {
      type: 'number',
      name: 'quantity',
      message: `Quantity (${selectedProduct.unit}):`,
      validate: (input) => (input > 0 ? true : 'Quantity must be greater than 0')
    }
  ]);

  console.log('\n--- Order Summary ---');
  console.log(`Product: ${selectedProduct.name}`);
  console.log(`Category: ${selectedProduct.category}`);
  console.log(`Quantity: ${quantity} ${selectedProduct.unit}`);
  console.log(`Price per unit: ${selectedProduct.prices[selectedRegion]} ₽`);
  console.log(`Total: ${quantity * selectedProduct.prices[selectedRegion]} ₽`);

  const { confirmOrder } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirmOrder',
      message: 'Confirm order?',
      default: false
    }
  ]);

  let orderData = {
    region: selectedRegion,
    productId: selectedProduct.id,
    productName: selectedProduct.name,
    category: selectedProduct.category,
    quantity: quantity,
    unit: selectedProduct.unit,
    pricePerUnit: selectedProduct.prices[selectedRegion],
    totalPrice: quantity * selectedProduct.prices[selectedRegion],
    date: new Date().toISOString()
  };

  if (!confirmOrder) {
    console.log('\n🤔 Looking for better options...\n');

    const currentCategory = selectedProduct.category;

    const categoryProducts = catalog.products.filter(
      p => p.category === currentCategory && p.prices[selectedRegion]
    );

    const cheapestProduct = categoryProducts.reduce((min, product) => {
      return product.prices[selectedRegion] < min.prices[selectedRegion] ? product : min;
    });

    let retentionOffer;

    if (cheapestProduct.id === selectedProduct.id) {
      const discountedPrice = selectedProduct.prices[selectedRegion] * 0.95;
      retentionOffer = {
        type: 'discount',
        product: selectedProduct,
        originalPrice: selectedProduct.prices[selectedRegion],
        newPrice: Math.round(discountedPrice),
        discount: 5
      };

      console.log(`💰 Special offer! 5% discount on "${selectedProduct.name}"`);
      console.log(`Price: ${retentionOffer.originalPrice} ₽ → ${retentionOffer.newPrice} ₽`);
    } else {
      retentionOffer = {
        type: 'alternative',
        product: cheapestProduct,
        price: cheapestProduct.prices[selectedRegion],
        savings: selectedProduct.prices[selectedRegion] - cheapestProduct.prices[selectedRegion]
      };

      console.log(`💡 We recommend a better option:`);
      console.log(`"${cheapestProduct.name}" — ${retentionOffer.price} ₽/${cheapestProduct.unit}`);
      console.log(`Savings: ${retentionOffer.savings} ₽ per unit`);
    }

    const { finalConfirm } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'finalConfirm',
        message: 'Confirm order with this offer?',
        default: false
      }
    ]);

    if (!finalConfirm) {
      console.log('\n❌ Order cancelled.');
      return;
    }

    if (retentionOffer.type === 'discount') {
      orderData.pricePerUnit = retentionOffer.newPrice;
      orderData.totalPrice = quantity * retentionOffer.newPrice;
      orderData.note = `5% discount applied (was ${retentionOffer.originalPrice} ₽)`;
    } else {
      orderData.productId = retentionOffer.product.id;
      orderData.productName = retentionOffer.product.name;
      orderData.pricePerUnit = retentionOffer.price;
      orderData.totalPrice = quantity * retentionOffer.price;
      orderData.note = `Replaced with better option (savings ${retentionOffer.savings} ₽ per unit)`;
    }
  }

  const ordersDir = path.join(__dirname, 'orders');
  if (!fs.existsSync(ordersDir)) {
    fs.mkdirSync(ordersDir);
  }

  const timestamp = Date.now();
  const orderFileName = `order_${timestamp}.json`;
  const orderFilePath = path.join(ordersDir, orderFileName);

  fs.writeFileSync(orderFilePath, JSON.stringify(orderData, null, 2));

  console.log('\n✅ Order saved successfully!');
  console.log(`File: ${orderFileName}`);
}

main().catch(error => {
  console.error('Application error:', error);
  process.exit(1);
});