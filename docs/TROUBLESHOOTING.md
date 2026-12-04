# Troubleshooting

- **Setup prompt / NOT_CONFIGURED:** configure your own existing sessions locally.
  Marketdata is needed for prices/charts; Interactive is needed for account reads.
- **Expired/denied session:** renew through your broker's approved flow and update
  the private file or environment. This UI does not log in or rotate tokens.
- **HTML/redirect/connection error:** verify the full broker API prefix and valid
  HTTPS certificate. Do not disable TLS verification. The website URL may differ
  from the actual API base URL.
- **Unknown table shape:** inspect the sanitized raw response, then report a minimal
  shape with all private data removed. Missing mappings do not imply an empty account.
- **No P&L or LTP:** the broker did not supply a recognized value. Missing is not zero;
  derivatives multipliers and charges are not guessed.
- **No history / timestamp mismatch:** verify the current contract, history entitlement,
  supported interval and broker timestamp convention. An expired instrument may have
  no history. The app does not silently adjust epochs or fabricate candles.
- **Rate limited:** stop/reduce polling, close extra tabs and wait. The package cannot
  increase broker API limits. Auto refresh stops on a 429.
- **Port occupied:** run `python -m xts_terminal run --port 8771` and open that URL.
- **Import/install issue:** use a fresh Python 3.11+ environment with Git installed.
  Reinstall using the documented tagged source or wheel; Node/npm are not runtime
  dependencies.
- **The public demo will not connect:** correct—real account access is provided only
  by the local backend. There is no credential form on GitHub Pages.

Never paste tokens, app secrets, passwords or unredacted account payloads into a
public issue. Use synthetic fixtures to demonstrate schema differences.
