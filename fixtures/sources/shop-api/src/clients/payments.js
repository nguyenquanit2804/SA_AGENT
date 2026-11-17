const axios = require("axios");

const PAYMENTS_URL = "https://payments.shop-partner.test/v1";

exports.refund = (orderId) => axios.post(`${PAYMENTS_URL}/refunds`, { orderId });
