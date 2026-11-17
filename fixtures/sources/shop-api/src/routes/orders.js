const router = require("express").Router();
const payments = require("../clients/payments");

router.post("/:orderId/cancel", async (req, res) => {
  await payments.refund(req.params.orderId);
  res.status(202).end();
});

module.exports = router;
