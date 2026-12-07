import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RichText } from '@/ui/RichText'

describe('RichText', () => {
  it('renders a pipe table with a header row as a table, with inline formatting in cells', () => {
    render(
      <RichText
        text={'Before.\n\n| Level | Snapshot |\n| --- | --- |\n| `READ COMMITTED` | per **statement** |\n\nAfter.'}
      />,
    )
    const table = screen.getByRole('table')
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Level', 'Snapshot'])
    expect(table.querySelector('td code')?.textContent).toBe('READ COMMITTED')
    expect(table.querySelector('td strong')?.textContent).toBe('statement')
    expect(screen.getByText('Before.')).toBeInTheDocument()
    expect(screen.getByText('After.')).toBeInTheDocument()
  })

  it('leaves a line of pipes without a rule row as a paragraph', () => {
    render(<RichText text={'| not | a table |'} />)
    expect(screen.queryByRole('table')).toBeNull()
  })
})
