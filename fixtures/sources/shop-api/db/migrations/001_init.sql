-- Synthetic schema for the shop-api fixture.
CREATE TABLE customer_order (
  id          BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  status      VARCHAR(20) NOT NULL, -- placed | cancelled
  total       NUMERIC(12, 2)
);

create table if not exists order_line (
  order_id BIGINT NOT NULL REFERENCES customer_order (id),
  line_no  INT NOT NULL,
  sku      VARCHAR(40) NOT NULL,
  qty      INT,
  CONSTRAINT pk_order_line PRIMARY KEY (order_id, line_no)
);
