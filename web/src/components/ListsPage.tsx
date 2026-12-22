import { ImportList } from './ImportList'
import { customLists, type CustomList, type ListInfo } from '../lib/lists'

export function ListsPage(props: {
  index: ListInfo[]
  custom: CustomList[]
  selected: string[]
  poolSize: number
  onSelect: (ids: string[]) => void
  onCustomChange: (lists: CustomList[]) => void
}) {
  const { index, custom, selected } = props
  const toggle = (id: string) =>
    props.onSelect(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  const remove = async (id: string) => {
    await customLists.remove(id)
    props.onSelect(selected.filter((x) => x !== id))
    props.onCustomChange(custom.filter((list) => list.id !== id))
  }

  const add = async (list: CustomList) => {
    await customLists.save(list)
    props.onCustomChange([...custom, list])
    props.onSelect([...selected, list.id])
  }

  const box = (id: string, name: string) => (
    <label className="check strong">
      <input type="checkbox" checked={selected.includes(id)} onChange={() => toggle(id)} />
      <bdi>{name}</bdi>
    </label>
  )

  return (
    <>
      <div className="page-head">
        <h1>Word lists</h1>
        <span className="muted pool-size">
          {props.poolSize.toLocaleString('en')} different words selected
        </span>
      </div>
      <p className="muted">Pick one or mix several. A bigger pool adds more bits to each word.</p>

      <div className="table-wrap">
        <table className="lists">
          <thead>
            <tr>
              <th>Language</th>
              <th>List</th>
              <th className="num">Words</th>
              <th>Author</th>
              <th>Licence</th>
            </tr>
          </thead>
          <tbody>
            {custom.map((list) => (
              <tr key={list.id}>
                <td>{box(list.id, list.name)}</td>
                <td>
                  Imported{' '}
                  <button
                    type="button"
                    className="danger small"
                    onClick={() => remove(list.id)}
                    aria-label={`Delete ${list.name}`}
                  >
                    Delete
                  </button>
                </td>
                <td className="num">{list.words.length.toLocaleString('en')}</td>
                <td />
                <td />
              </tr>
            ))}
            {index.map((list) => (
              <tr key={list.id}>
                <td>{box(list.id, list.language)}</td>
                <td>
                  <a href={list.homepage} target="_blank" rel="noopener noreferrer">
                    {list.name}
                  </a>
                </td>
                <td className="num">{list.words.toLocaleString('en')}</td>
                <td className="muted small">{list.attribution}</td>
                <td className="muted small nowrap">{list.licence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Import</h3>
      <ImportList onImport={add} />
    </>
  )
}
