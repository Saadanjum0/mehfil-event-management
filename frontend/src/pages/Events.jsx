import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApi } from '../api'
import EventCard from '../components/EventCard'
import { Empty, ErrorMessage, Loading } from '../components/Status'

const PAGE_SIZE = 9   // same as PAGE_SIZE in the Django settings

export default function Events() {
  // The filters live in the URL (?search=&category=&ordering=&page=), so a
  // filtered list can be bookmarked, shared and survives a refresh.
  const [params, setParams] = useSearchParams()
  const search = params.get('search') || ''
  const category = params.get('category') || ''
  const ordering = params.get('ordering') || 'starts_at'
  const page = Number(params.get('page')) || 1

  const categories = useApi('/categories/')
  const query = new URLSearchParams({ search, category, ordering, page })
  const events = useApi(`/events/?${query}`)
  const pages = events.data ? Math.ceil(events.data.count / PAGE_SIZE) : 0

  function update(changes) {
    const next = { search, category, ordering, page: 1, ...changes }
    // leave default values out of the URL
    if (!next.search) delete next.search
    if (!next.category) delete next.category
    if (next.ordering === 'starts_at') delete next.ordering
    if (next.page === 1) delete next.page
    setParams(next)
  }

  // A page number past the end (an old bookmark, or events that have since finished)
  // goes back to the first page instead of showing an error.
  const pastTheEnd = events.error?.status === 404 && page > 1
  useEffect(() => {
    if (pastTheEnd) update({ page: 1 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastTheEnd])

  return (
    <section className="page">
      <h1>Browse events</h1>

      <form className="filters" role="search"
            onSubmit={(e) => { e.preventDefault(); update({ search: e.target.search.value.trim() }) }}>
        {/* key: the box is re-created with the new text whenever the URL's search changes */}
        <input type="search" name="search" key={search} defaultValue={search}
               placeholder="Search events, venues or cities" aria-label="Search events" />
        <select name="category" value={category} onChange={(e) => update({ category: e.target.value })} aria-label="Category">
          <option value="">All categories</option>
          {categories.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select name="ordering" value={ordering} onChange={(e) => update({ ordering: e.target.value })} aria-label="Sort by">
          <option value="starts_at">Soonest first</option>
          <option value="price">Price: low to high</option>
          <option value="-price">Price: high to low</option>
        </select>
        <button className="btn">Search</button>
      </form>

      {events.loading && !events.data && <Loading />}
      {events.error && !pastTheEnd && <ErrorMessage error={events.error} onRetry={events.reload} />}

      {events.data && (
        <div className={events.loading ? 'refreshing' : ''}>
          <p className="muted result-count">
            {events.data.count} event{events.data.count === 1 ? '' : 's'}
            {search && <> for “{search}”</>}
          </p>

          {events.data.count === 0 ? (
            <Empty title="No events match your search">
              <p className="muted">Try a different word or clear the filters.</p>
              <button className="btn btn-outline" onClick={() => setParams({})}>
                Clear filters
              </button>
            </Empty>
          ) : (
            <div className="grid">
              {events.data.results.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          )}

          {pages > 1 && (
            <nav className="pagination" aria-label="Pages">
              <button className="btn btn-outline btn-small" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>
                Previous
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button className="btn btn-outline btn-small" disabled={page >= pages} onClick={() => update({ page: page + 1 })}>
                Next
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  )
}
