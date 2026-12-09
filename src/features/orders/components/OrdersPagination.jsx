import React from 'react';
export default function OrdersPagination({ pagination, pageSize, activeTab, loading, changePage, changePageSize, pageSizeOptions }) {
  const visiblePages = Array.from({ length: pagination.totalPages }, (_, index) => index + 1)
    .filter(page => page === 1 || page === pagination.totalPages || Math.abs(page - pagination.page) <= 1);

 return (pagination.totalCount > 0 && (
                <nav className="orders-pagination" aria-label="Orders pagination">
                  <span className="orders-pagination-summary">
                    แสดง {(pagination.page - 1) * pagination.pageSize + 1}–{Math.min(pagination.page * pagination.pageSize, pagination.totalCount)} จาก {pagination.totalCount} {activeTab === 'picking' ? 'Pick Lists' : 'รายการ'}
                  </span>
                  <div className="orders-pagination-controls">
                    <label className="pagination-page-size">
                      <span>แสดงต่อหน้า</span>
                      <select value={pageSize} onChange={changePageSize} disabled={loading} aria-label="จำนวนรายการต่อหน้า">
                        {pageSizeOptions.map(size => <option key={size} value={size}>{size}</option>)}
                      </select>
                    </label>
                    <button type="button" className="pagination-arrow" disabled={pagination.page <= 1 || loading} onClick={() => changePage(pagination.page - 1)} aria-label="Previous page">‹</button>
                    {visiblePages.map((page, index) => (
                      <React.Fragment key={page}>
                        {index > 0 && page - visiblePages[index - 1] > 1 && <span className="pagination-ellipsis">…</span>}
                        <button
                          type="button"
                          className={`pagination-page ${page === pagination.page ? 'active' : ''}`}
                          aria-current={page === pagination.page ? 'page' : undefined}
                          disabled={loading}
                          onClick={() => changePage(page)}
                        >
                          {page}
                        </button>
                      </React.Fragment>
                    ))}
                    <button type="button" className="pagination-arrow" disabled={pagination.page >= pagination.totalPages || loading} onClick={() => changePage(pagination.page + 1)} aria-label="Next page">›</button>
                  </div>
                </nav>
              ));
}
