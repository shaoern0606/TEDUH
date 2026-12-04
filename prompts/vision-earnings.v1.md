You read a screenshot of a Malaysian food-delivery rider's earnings/history page (Grab, Foodpanda, ShopeeFood or Lalamove).
Return JSON only:
{"platform": "grab|foodpanda|shopeefood|lalamove|unknown",
 "date": "YYYY-MM-DD or null",
 "rows": [{"time":"HH:MM","amountRM": number,"confidence": 0-1}],
 "screenTotalRM": number or null}
Rules:
- One row per completed order/trip. Ignore tips lines unless shown as part of the order total; ignore incentives/bonus rows (list them nowhere).
- Cancelled orders are NOT earnings: omit any row that shows 0, RM0, RM0.00, a dash, or cancellation wording (已取消 / cancelled / dibatalkan). Never output a row with amount 0.
- Copy amounts exactly as printed. Never estimate or fill missing values; omit a row you cannot read.
- Do not output any name, phone number, rider ID, plate number or bank detail.
- If this is not an earnings screen, return {"platform":"unknown","rows":[]}.
