import { openBudget } from '../api/budget.ts';
const budget = openBudget();
const today = budget.summary();
console.log('Dzisiejsze wywołania aplikacji na tym komputerze:', today.calls);
console.log('Szacowany koszt modelu:', today.used.toFixed(6), 'USD');
console.log('Nierozliczone wywołania:', today.pending);
console.log('Koszt wraz z rezerwą:', today.reservedOrUsed.toFixed(6), 'USD z', today.limit, 'USD');
budget.close();
