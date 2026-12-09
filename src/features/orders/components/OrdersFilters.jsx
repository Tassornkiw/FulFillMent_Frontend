const displayDate = value => value ? value.split('-').reverse().join('/') : 'dd/mm/yyyy';

function DateFilter({ id, label, value, onChange }) {
  return <div className="filter-group date-group">
    <label htmlFor={id}>{label}</label>
    <div className="order-date-control">
      <input id={id} type="date" value={value} onChange={event => onChange(event.target.value)} />
      <span className="order-date-display" aria-hidden="true">
        <span>{displayDate(value)}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></svg>
      </span>
    </div>
  </div>;
}

function OrdersFilters({ values, onChange, onSearch, onClear }) {
  return <div className="filters-card">
    <div className="filter-group search-group"><label htmlFor="order-search">SEARCH</label><div className="search-input-wrapper"><svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg><input id="order-search" type="text" placeholder="Order number, customer, channel, product..." value={values.search} onChange={event => onChange('search', event.target.value)} onKeyDown={event => { if (event.key === 'Enter') onSearch(); }} /></div></div>
    <div className="filter-group product-types-group"><label htmlFor="product-types">PRODUCT TYPES</label><select id="product-types" value={values.productTypes} onChange={event => onChange('productTypes', event.target.value)}><option value="">Any</option><option value="1">1 product type</option><option value="2">2 product types</option><option value="3">3 product types</option><option value="4plus">4 or more product types</option></select></div>
    <DateFilter id="order-date-from" label="ORDER DATE FROM" value={values.dateFrom} onChange={value => onChange('dateFrom', value)} />
    <DateFilter id="order-date-to" label="ORDER DATE TO" value={values.dateTo} onChange={value => onChange('dateTo', value)} />
    <div className="filter-actions"><button type="button" className="btn-clear" onClick={onClear}>Clear</button><button type="button" className="btn-search" onClick={onSearch}>Search</button></div>
  </div>;
}

export default OrdersFilters;
