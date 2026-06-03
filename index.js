const fs = require('fs');
const path = require('path');
const inquirer = require('inquirer');

function loadCatalog() {
  try {
    const data = fs.readFileSync('./catalog.json', 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error loading catalog:', error.message);
    process.exit(1);
  }
}

function getRegions(catalog) {
  const regions = new Set();
  catalog.products.forEach(product => {
    Object.keys(product.prices).forEach(region => regions.add(region));
  });
  return Array.from(regions);
}

function getProductsForRegion(catalog, region) {
  return catalog.products.map(product => ({
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.prices[region]
  }));
}

function findCheapestInCategory(catalog, category, region) {
  const productsInCategory = catalog.products.filter(
    p => p.category === category
  );

  let cheapest = null;
  let minPrice = Infinity;

  productsInCategory.forEach(product => {
    const price = product.prices[region];
    if (price < minPrice) {
      minPrice = price;
      cheapest = { ...product, price };
    }
  });

  return cheapest;
}

function getRetentionOffer(catalog, currentProduct, region) {
  const cheapest = findCheapestInCategory(catalog, currentProduct.category, region);

  if (currentProduct.id === cheapest.id) {
    const discountedPrice = Math.round(currentProduct.price * 0.95);
    return {
      type: 'discount',
      product: currentProduct,
      originalPrice: currentProduct.price,
      finalPrice: discountedPrice,
      message: `Special offer! 5% discount on "${currentProduct.name}"\nWas: ${currentProduct.price} RUB → Now: ${discountedPrice} RUB`
    };
  }

  return {
    type: 'alternative',
    product: cheapest,
    originalPrice: currentProduct.price,
    finalPrice: cheapest.price,
    message: `We recommend a better deal:\n"${cheapest.name}" — ${cheapest.price} RUB\n(you save: ${currentProduct.price - cheapest.price} RUB)`
  };
}

function saveOrder(order) {
  const ordersDir = path.join(__dirname, 'orders');

  if (!fs.existsSync(ordersDir)) {
    fs.mkdirSync(ordersDir);
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `order_${timestamp}.json`;
  const filepath = path.join(ordersDir, filename);

  fs.writeFileSync(filepath, JSON.stringify(order, null, 2), 'utf-8');
  console.log(`\nOrder saved: ${filename}`);
}

async function main() {
  console.log('Construction Materials Order System\n');

  const catalog = loadCatalog();
  const regions = getRegions(catalog);

  const { region } = await inquirer.prompt([
    {
      type: 'list',
      name: 'region',
      message: 'Select region:',
      choices: regions
    }
  ]);

  console.log(`\nRegion: ${region}\n`);

  const products = getProductsForRegion(catalog, region);
  
  console.log('Available products:\n');
  products.forEach((p, index) => {
    console.log(`${index + 1}. ${p.name} — ${p.price} RUB (${p.category})`);
  });

  const { productIndex } = await inquirer.prompt([
    {
      type: 'number',
      name: 'productIndex',
      message: '\nEnter product number:',
      validate: (input) => {
        const num = parseInt(input);
        if (num >= 1 && num <= products.length) return true;
        return `Enter number from 1 to ${products.length}`;
      }
    }
  ]);

  const selectedProduct = products[productIndex - 1];
  const fullProduct = catalog.products.find(p => p.id === selectedProduct.id);

  console.log(`\nYour order:\n${selectedProduct.name}\nPrice: ${selectedProduct.price} RUB\n`);

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: 'Confirm order?',
      default: true
    }
  ]);

  let finalProduct = selectedProduct;
  let finalPrice = selectedProduct.price;

  if (!confirm) {
    console.log('\nWait, we have an offer for you...\n');

    const offer = getRetentionOffer(catalog, fullProduct, region);
    console.log(offer.message);

    const { acceptOffer } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'acceptOffer',
        message: '\nAccept this offer?',
        default: true
      }
    ]);

    if (!acceptOffer) {
      console.log('\nOrder cancelled. Thank you!');
      return;
    }

    if (offer.type === 'alternative') {
      finalProduct = catalog.products.find(p => p.id === offer.product.id);
      finalPrice = offer.finalPrice;
    } else {
      finalPrice = offer.finalPrice;
    }
  }

  const order = {
    orderId: `ORD-${Date.now()}`,
    date: new Date().toISOString(),
    region: region,
    product: {
      id: finalProduct.id,
      name: finalProduct.name,
      category: finalProduct.category
    },
    price: finalPrice,
    status: 'confirmed'
  };

  saveOrder(order);
  console.log('\nOrder successfully created!');
}

main().catch(error => {
  console.error('Application error:', error.message);
  process.exit(1);
});