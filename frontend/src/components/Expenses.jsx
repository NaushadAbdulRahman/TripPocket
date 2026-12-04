import { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../services/api.js';
import { formatDate, formatLKR } from './tripFormat.js';

const CATEGORIES = ['Food', 'Transport', 'Accommodation', 'Activities', 'Other'];
const EMPTY_FORM = { title: '', category: 'Food', amount: '', date: '' };

function toDateInputValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function today() {
  return toDateInputValue(new Date());
}

function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function getFocusable(container) {
  if (!container) return [];
  return [...container.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.disabled && element.offsetParent !== null);
}

function useEscapeKey(onEscape, disabled) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !disabled) onEscape();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onEscape, disabled]);
}

function useDialogFocus(active, dialogRef) {
  useEffect(() => {
    if (!active) return undefined;
    const previous = document.activeElement;
    const container = dialogRef.current;
    const focusables = getFocusable(container);
    (focusables[0] || container)?.focus();

    function trapFocus(event) {
      if (event.key !== 'Tab') return;
      const items = getFocusable(dialogRef.current);
      if (items.length === 0) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', trapFocus);
    return () => {
      document.removeEventListener('keydown', trapFocus);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [active, dialogRef]);
}

function useBodyScrollLock(active) {
  useEffect(() => {
    if (!active) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);
}

function CategoryIcon({ category }) {
  const common = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (category === 'Food') return <svg {...common}><path d="M7 3v7M11 3v7M9 3v7M9 10v11M17 3v8a2 2 0 1 1-4 0V3" /></svg>;
  if (category === 'Transport') return <svg {...common}><path d="M5 16V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v9" /><path d="M5 16h14v2a1 1 0 0 1-1 1h-1l-1-2H8l-1 2H6a1 1 0 0 1-1-1Z" /><circle cx="8.5" cy="12.5" r="1" fill="currentColor" stroke="none" /><circle cx="15.5" cy="12.5" r="1" fill="currentColor" stroke="none" /></svg>;
  if (category === 'Accommodation') return <svg {...common}><path d="M3 20V7l9-4 9 4v13" /><path d="M9 20v-6h6v6" /></svg>;
  if (category === 'Activities') return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="m8.5 8.5 7 7M15.5 8.5l-7 7" /></svg>;
  return <svg {...common}><path d="M20 12V8a2 2 0 0 0-2-2h-4l-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="m14 17 2 2 4-5" /></svg>;
}

function ExpenseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2Z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  );
}

export function ExpenseCard({ onClick }) {
  return (
    <button type="button" className="module-card expense-card" onClick={onClick} aria-label="Open Expense Management">
      <span className="card-icon" aria-hidden="true"><ExpenseIcon /></span>
      <span className="card-title">Expense Management</span>
      <span className="card-description">Add, track, search and filter expenses for each trip.</span>
      <span className="card-action">Open module <span aria-hidden="true">→</span></span>
    </button>
  );
}

export default function ExpensePage({ tripId, trip: tripProp, onBack, onExpensesChanged }) {
  const [trip, setTrip] = useState(tripProp || null);
  const [expenses, setExpenses] = useState([]);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [expensesError, setExpensesError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [expensesKey, setExpensesKey] = useState(0);
  const formDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const titleId = 'expense-title-input';
  const categoryId = 'expense-category-input';
  const amountId = 'expense-amount-input';
  const dateId = 'expense-date-input';

  useEffect(() => {
    setTrip(tripProp || null);
  }, [tripProp]);

  useEffect(() => {
    if (tripProp || !tripId) return undefined;
    const controller = new AbortController();
    apiRequest(`/trips/${tripId}`, { signal: controller.signal })
      .then(data => setTrip(data))
      .catch(error => {
        if (error.name !== 'AbortError') setTrip(null);
      });
    return () => controller.abort();
  }, [tripId, tripProp]);

  useEffect(() => {
    setSearch('');
    setCategoryFilter('');
    setDateFilter('');
  }, [tripId]);

  useEffect(() => {
    if (!tripId) {
      setExpenses([]);
      setExpensesError('');
      return undefined;
    }
    let active = true;
    setLoadingExpenses(true);
    setExpensesError('');
    apiRequest(`/trips/${tripId}/expenses`)
      .then(data => {
        if (active) setExpenses(Array.isArray(data) ? data : []);
      })
      .catch(error => {
        if (active) {
          setExpenses([]);
          setExpensesError(error.message || 'Unable to load expenses.');
        }
      })
      .finally(() => {
        if (active) setLoadingExpenses(false);
      });
    return () => {
      active = false;
    };
  }, [tripId, expensesKey]);

  useEscapeKey(() => closeForm(), !formOpen || saving);
  useEscapeKey(() => cancelDelete(), !deleteTarget || deleting);
  useDialogFocus(formOpen, formDialogRef);
  useDialogFocus(Boolean(deleteTarget), deleteDialogRef);
  useBodyScrollLock(formOpen || Boolean(deleteTarget));

  useEffect(() => {
    function onKeyDown(event) {
      if (formOpen || deleteTarget || saving || deleting) return;
      if (event.key.toLowerCase() !== 'n' || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (isEditableTarget(event.target) || !tripId) return;
      event.preventDefault();
      openCreateForm();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const totalSpent = useMemo(() => expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0), [expenses]);
  const budget = Number(trip?.budget);
  const hasBudget = Number.isFinite(budget) && budget > 0;
  const remaining = hasBudget ? budget - totalSpent : null;
  const overBudget = hasBudget && remaining < 0;

  const filteredExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();
    return expenses.filter(expense => {
      const matchesSearch = !query || String(expense.title || '').toLowerCase().includes(query);
      const matchesCategory = !categoryFilter || expense.category === categoryFilter;
      const matchesDate = !dateFilter || toDateInputValue(expense.date) === dateFilter;
      return matchesSearch && matchesCategory && matchesDate;
    });
  }, [expenses, search, categoryFilter, dateFilter]);

  const activeFilters = [
    search.trim() ? { key: 'search', label: `Search: ${search.trim()}`, clear: () => setSearch('') } : null,
    categoryFilter ? { key: 'category', label: `Category: ${categoryFilter}`, clear: () => setCategoryFilter('') } : null,
    dateFilter ? { key: 'date', label: `Date: ${formatDate(dateFilter)}`, clear: () => setDateFilter('') } : null,
  ].filter(Boolean);

  function resetForm() {
    setFormOpen(false);
    setEditingExpense(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
  }

  function closeForm() {
    if (!saving) resetForm();
  }

  function openCreateForm() {
    if (!tripId) return;
    setEditingExpense(null);
    setForm({ ...EMPTY_FORM, date: today() });
    setFormErrors({});
    setFormOpen(true);
  }

  function openEditForm(expense) {
    setEditingExpense(expense);
    setForm({
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      date: toDateInputValue(expense.date),
    });
    setFormErrors({});
    setFormOpen(true);
  }

  function validateForm() {
    const errors = {};
    const title = form.title.trim();
    if (!title) errors.title = 'Expense title is required.';
    else if (title.length > 120) errors.title = 'Expense title cannot exceed 120 characters.';
    if (!CATEGORIES.includes(form.category)) errors.category = 'Choose a valid category.';
    const amount = Number(form.amount);
    if (!form.amount || !Number.isFinite(amount) || amount <= 0) errors.amount = 'Enter an amount greater than zero.';
    if (!form.date) errors.date = 'Expense date is required.';
    else if (Number.isNaN(new Date(form.date).getTime())) errors.date = 'Enter a valid date.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function saveExpense(event) {
    event.preventDefault();
    if (!validateForm()) return;
    setSaving(true);
    const payload = {
      title: form.title.trim(),
      category: form.category,
      amount: Number(form.amount),
      date: form.date,
    };
    try {
      if (editingExpense) {
        await apiRequest(`/expenses/${editingExpense._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest(`/trips/${tripId}/expenses`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      setExpensesKey(key => key + 1);
      onExpensesChanged?.();
    } catch (error) {
      setFormErrors({ submit: error.message || 'Unable to save expense.' });
    } finally {
      setSaving(false);
    }
  }

  function cancelDelete() {
    if (!deleting) setDeleteTarget(null);
  }

  async function removeExpense() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/expenses/${deleteTarget._id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setExpensesKey(key => key + 1);
      onExpensesChanged?.();
    } catch (error) {
      setExpensesError(error.message || 'Unable to delete expense.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function clearFilters() {
    setSearch('');
    setCategoryFilter('');
    setDateFilter('');
  }

  return (
    <section className="expense-page" aria-labelledby="expense-title">
      <div className="page-heading">
        <div>
          <nav className="expense-breadcrumb" aria-label="Breadcrumb">
            <a href="#">My Trips</a>
            <span aria-hidden="true">/</span>
            <span>{trip?.name || 'Trip'}</span>
            <span aria-hidden="true">/</span>
            <span className="current">Expenses</span>
          </nav>
          <p className="eyebrow">TRIP EXPENSES</p>
          <h2 id="expense-title">Expense Management</h2>
          <p className="page-subtitle">Track spending for {trip?.name || 'this trip'} and keep the budget visible.</p>
        </div>
        <div className="expense-actions">
          <button type="button" className="button primary" onClick={openCreateForm} disabled={!tripId} title="Add expense (N)">
            <span aria-hidden="true">+</span> Add Expense
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <article className="stat-card">
          <span className="stat-label">Expenses logged</span>
          <strong>{expenses.length}</strong>
          <p className="stat-meta">{filteredExpenses.length === expenses.length ? 'All items visible' : `${filteredExpenses.length} shown by filters`}</p>
        </article>
        <article className="stat-card accent">
          <span className="stat-label">Total spent</span>
          <strong>{formatLKR(totalSpent)}</strong>
          <p className="stat-meta">
            {hasBudget ? (
              <span className={`budget-pill ${overBudget ? 'over' : 'under'}`}>
                {overBudget ? `${formatLKR(Math.abs(remaining))} over budget` : `${formatLKR(remaining)} remaining`}
              </span>
            ) : (
              'Budget unavailable'
            )}
          </p>
        </article>
      </div>

      <div className="filters">
        <div className="filters-top">
          <div>
            <p className="filters-title">Find an expense</p>
            <p className="filters-caption">Showing {filteredExpenses.length} of {expenses.length}</p>
          </div>
        </div>
        <div className="filters-controls">
          <label className="field">
            <span>Search</span>
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search by title"
              aria-label="Search expenses by title"
            />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" value={dateFilter} onChange={event => setDateFilter(event.target.value)} aria-label="Filter by exact date" />
          </label>
        </div>
        {activeFilters.length > 0 && (
          <div className="active-filters" aria-label="Active filters">
            {activeFilters.map(filter => (
              <button key={filter.key} type="button" className="filter-chip" onClick={filter.clear}>
                <span>{filter.label}</span>
                <span aria-hidden="true">×</span>
              </button>
            ))}
            <button type="button" className="button ghost small" onClick={clearFilters}>Clear all</button>
          </div>
        )}
      </div>

      {expensesError && (
        <div className="notice error" role="alert">
          <div>
            <strong>Could not load expenses.</strong>
            <p>{expensesError}</p>
          </div>
          <button type="button" className="button secondary" onClick={() => setExpensesKey(key => key + 1)}>Try again</button>
        </div>
      )}

      {loadingExpenses ? (
        <div className="skeleton-list" aria-hidden="true">
          {[0, 1, 2].map(item => <div key={item} className="skeleton-row" />)}
        </div>
      ) : !tripId ? (
        <div className="notice empty">
          <p>Select a trip to view its expenses.</p>
        </div>
      ) : filteredExpenses.length === 0 ? (
        <div className="notice empty">
          <div className="empty-icon" aria-hidden="true"><ExpenseIcon /></div>
          <strong>{expenses.length ? 'No matching expenses' : 'No expenses yet'}</strong>
          <p>{expenses.length ? 'Try a different search or clear the active filters.' : 'Add your first expense to start tracking this trip.'}</p>
          {expenses.length ? (
            <button type="button" className="button secondary" onClick={clearFilters}>Clear filters</button>
          ) : (
            <button type="button" className="button primary" onClick={openCreateForm}>Add your first expense</button>
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="expense-table">
            <thead>
              <tr>
                <th scope="col">Expense</th>
                <th scope="col">Category</th>
                <th scope="col" className="amount-col">Amount</th>
                <th scope="col">Date</th>
                <th scope="col" className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.map(expense => (
                <tr key={expense._id}>
                  <td data-label="Expense" className="expense-title-cell">
                    <span className="expense-title">{expense.title}</span>
                  </td>
                  <td data-label="Category">
                    <span className={`badge ${String(expense.category).toLowerCase()}`}>
                      <CategoryIcon category={expense.category} />
                      {expense.category}
                    </span>
                  </td>
                  <td data-label="Amount" className="amount-col">{formatLKR(Number(expense.amount))}</td>
                  <td data-label="Date">{formatDate(expense.date)}</td>
                  <td data-label="Actions" className="actions">
                    <button type="button" className="icon-action" onClick={() => openEditForm(expense)} aria-label={`Edit ${expense.title}`} title="Edit">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" /></svg>
                    </button>
                    <button type="button" className="icon-action danger" onClick={() => setDeleteTarget(expense)} aria-label={`Delete ${expense.title}`} title="Delete">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M7 6l1 14h8l1-14" /><path d="M10 11v5M14 11v5" /></svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen && (
        <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeForm(); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="form-title" ref={formDialogRef} tabIndex={-1}>
            <form onSubmit={saveExpense} noValidate>
              <div className="modal-header">
                <div>
                  <p className="eyebrow">{editingExpense ? 'EDIT' : 'NEW EXPENSE'}</p>
                  <h3 id="form-title">{editingExpense ? 'Edit expense' : 'Add expense'}</h3>
                </div>
                <button type="button" className="icon-button" onClick={closeForm} aria-label="Close dialog">×</button>
              </div>
              <div className="form-grid">
                <label className="field full" htmlFor={titleId}>
                  <span>Expense title</span>
                  <input
                    id={titleId}
                    type="text"
                    value={form.title}
                    onChange={event => setForm(current => ({ ...current, title: event.target.value }))}
                    placeholder="e.g. Dinner at Galle"
                    aria-invalid={Boolean(formErrors.title)}
                    aria-describedby={formErrors.title ? `${titleId}-error` : undefined}
                    maxLength={120}
                  />
                  {formErrors.title && <small id={`${titleId}-error`} role="alert">{formErrors.title}</small>}
                </label>
                <label className="field" htmlFor={categoryId}>
                  <span>Category</span>
                  <select
                    id={categoryId}
                    value={form.category}
                    onChange={event => setForm(current => ({ ...current, category: event.target.value }))}
                    aria-invalid={Boolean(formErrors.category)}
                    aria-describedby={formErrors.category ? `${categoryId}-error` : undefined}
                  >
                    {CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
                  </select>
                  {formErrors.category && <small id={`${categoryId}-error`} role="alert">{formErrors.category}</small>}
                </label>
                <label className="field" htmlFor={amountId}>
                  <span>Amount (LKR)</span>
                  <input
                    id={amountId}
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    value={form.amount}
                    onChange={event => setForm(current => ({ ...current, amount: event.target.value }))}
                    placeholder="0.00"
                    aria-invalid={Boolean(formErrors.amount)}
                    aria-describedby={formErrors.amount ? `${amountId}-error` : undefined}
                  />
                  {formErrors.amount && <small id={`${amountId}-error`} role="alert">{formErrors.amount}</small>}
                </label>
                <label className="field full" htmlFor={dateId}>
                  <span>Date</span>
                  <input
                    id={dateId}
                    type="date"
                    value={form.date}
                    onChange={event => setForm(current => ({ ...current, date: event.target.value }))}
                    aria-invalid={Boolean(formErrors.date)}
                    aria-describedby={formErrors.date ? `${dateId}-error` : undefined}
                  />
                  {formErrors.date && <small id={`${dateId}-error`} role="alert">{formErrors.date}</small>}
                </label>
              </div>
              {formErrors.submit && <p className="form-error" role="alert">{formErrors.submit}</p>}
              <div className="modal-actions">
                <button type="button" className="button secondary" onClick={closeForm} disabled={saving}>Cancel</button>
                <button type="submit" className="button primary" disabled={saving}>
                  {saving ? 'Saving...' : editingExpense ? 'Save changes' : 'Save expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) cancelDelete(); }}>
          <div className="modal small" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description" ref={deleteDialogRef} tabIndex={-1}>
            <h3 id="delete-title">Delete expense?</h3>
            <p id="delete-description">This will permanently remove the expense from this trip.</p>
            <div className="delete-summary">
              <p><strong>{deleteTarget.title}</strong></p>
              <p>{deleteTarget.category} · {formatLKR(Number(deleteTarget.amount))} · {formatDate(deleteTarget.date)}</p>
            </div>
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={cancelDelete} disabled={deleting}>Cancel</button>
              <button type="button" className="button danger" onClick={removeExpense} disabled={deleting}>
                {deleting ? 'Deleting...' : 'Delete expense'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
