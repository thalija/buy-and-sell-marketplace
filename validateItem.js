// Longest text allowed in each field. These match the columns in db/schema.sql.
const TEXT_LIMITS = {
  itemName: ['Item name', 100],
  category: ['Category', 35],
  location: ['Location', 254],
  status: ['Status', 35],
  description: ['Description', 500]
};

// Checks the add and edit forms. Returns the cleaned item, and an error message if something is wrong.
function validateItem(body) {
  const item = {};
  let error = null;

  for (const [field, [label, limit]] of Object.entries(TEXT_LIMITS)) {
    const value = typeof body[field] === 'string' ? body[field].replace(/\r\n/g, '\n').trim() : '';
    item[field] = value;
    if (!value) {
      error ??= `${label} is required.`;
    } else if ([...value].length > limit) {
      error ??= `${label} must be ${limit} characters or fewer.`;
    }
  }

  item.price = typeof body.price === 'string' ? body.price.trim() : '';
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(item.price)) {
    error ??= 'Price must be a number of 0 or more, with up to two decimal places.';
  }

  return { item, error };
}

module.exports = validateItem;
