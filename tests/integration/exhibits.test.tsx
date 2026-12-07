/** Evidence workbench renderers: filters change what is shown, never what the data says. */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { Exhibit as ExhibitData } from '@/domain/content/schema'
import { Exhibit } from '@/ui/exhibits/Exhibit'

afterEach(cleanup)

const logs: ExhibitData = {
  id: 'app',
  kind: 'logs',
  source: 'application',
  command: 'kubectl logs deploy/orders --since=10m',
  entries: [
    { at: '14:01:00', service: 'payments', level: 'INFO', message: 'Started' },
    {
      at: '14:02:07',
      service: 'orders',
      level: 'ERROR',
      message: 'Timeout calling payments',
      traceId: 't-1',
      detail: 'SocketTimeoutException',
    },
    { at: '14:02:09', service: 'orders', level: 'WARN', message: 'Retrying', traceId: 't-2' },
  ],
}

describe('log exhibit', () => {
  it('labels command output as simulated and narrows lines by severity, service, trace and text', async () => {
    const user = userEvent.setup()
    render(<Exhibit exhibit={logs} />)
    expect(screen.getByText(/Simulated output of/)).toHaveTextContent('kubectl logs deploy/orders --since=10m')
    expect(screen.getByRole('status')).toHaveTextContent('3 of 3 lines')

    await user.selectOptions(screen.getByLabelText('Severity'), 'WARN')
    expect(screen.getByRole('status')).toHaveTextContent('2 of 3 lines')
    await user.selectOptions(screen.getByLabelText('Trace id'), 't-1')
    expect(screen.getByRole('status')).toHaveTextContent('1 of 3 lines')
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Timeout calling payments')

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await user.type(screen.getByLabelText('Text'), 'retrying')
    expect(screen.getByRole('status')).toHaveTextContent('1 of 3 lines')
    await user.clear(screen.getByLabelText('Text'))
    await user.type(screen.getByLabelText('From'), 'soon')
    expect(screen.getByText('Use HH:MM or HH:MM:SS')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('3 of 3 lines')
  })
})

describe('metric exhibit', () => {
  it('states the measure, thresholds and marker kinds, and narrows the time window without changing values', async () => {
    const user = userEvent.setup()
    render(
      <Exhibit
        exhibit={{
          id: 'p99',
          kind: 'series',
          title: 'Checkout latency',
          xLabel: 'minutes since 14:00',
          unit: 'ms',
          measure: 'percentile',
          description: 'p99 per one-minute interval across all instances.',
          series: [
            {
              name: 'p99',
              points: [
                [0, 120],
                [5, 130],
                [10, 900],
                [15, 140],
              ],
            },
          ],
          markers: [{ x: 9, label: 'v2.4', kind: 'deploy' }],
          thresholds: [{ y: 500, label: 'SLO' }],
        }}
      />,
    )
    expect(screen.getByText(/Deployment: v2.4 at 9/)).toBeInTheDocument()
    expect(screen.getByText(/SLO at 500 ms/)).toBeInTheDocument()
    expect(screen.getByText(/cannot be averaged/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('From'), '5')
    await user.selectOptions(screen.getByLabelText('to'), '10')
    expect(screen.getByText(/showing 5 to 10/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /table/i }))
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(table).toHaveTextContent('900')
  })
})
