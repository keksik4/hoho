# sHoHop MCP na żywo

12 grudnia 2026, 17:58 czasu Warszawy. Sprawdzone na działającym serwerze `http://127.0.0.1:3217/mcp`, przez dwa bezpośrednie żądania POST bez logowania.

**Do filmu**

> Użyj sHoHop i narzędzia check_offer. Oceń ryzyko w wiadomości „Zapłać poza platformą, masz tylko 10 minut.”

Serwer zwrócił HTTP 200 i wynik `blocked`. Wskazał „Płatność poza serwisem” oraz „Presja czasu”. Pokaz można odtworzyć przyciskiem „Uruchom test” w panelu „Połącz z agentem”.

**Co potwierdzono**

- `tools/list` zwróciło HTTP 200 i trzy narzędzia oznaczone tylko do odczytu. Są to `check_offer`, `find_gifts` oraz `find_events`.
- Codex ma włączoną lokalną wtyczkę sHoHop 0.1.0, a jej zainstalowana konfiguracja wskazuje na port 3217.
- Claude Code ma skonfigurowany serwer sHoHop w tym projekcie na tym samym porcie. Nie ma go na liście wyłączonych serwerów projektu.
- Obie odpowiedzi bez nowej sesji MCP i bez ustawienia cookies. Bez wyszukiwania, płatności i zakupów. Test dotyczył działającego endpointu i konfiguracji obu klientów. Nie wykonywano rozmów przez modele klientów.
