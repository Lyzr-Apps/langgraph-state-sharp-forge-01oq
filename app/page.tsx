'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn, generateUUID } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Switch } from '@/components/ui/switch'
import {
  HiOutlineChatBubbleLeftRight,
  HiOutlinePlusCircle,
  HiOutlineChevronDown,
  HiOutlineChevronUp
} from 'react-icons/hi2'
import {
  TbDatabase,
  TbSql,
  TbBrain,
  TbSend,
  TbCopy,
  TbDownload,
  TbChevronLeft,
  TbChevronRight,
  TbRefresh,
  TbAlertTriangle,
  TbCheck,
  TbBulb,
  TbTrendingUp,
  TbTargetArrow,
  TbCode,
  TbListDetails,
  TbSparkles,
  TbCircleDot,
  TbTrash
} from 'react-icons/tb'
import { VscRobot } from 'react-icons/vsc'

// ─── Constants ─────────────────────────────────────────────────────────────
const MANAGER_AGENT_ID = '699fd43647668751fae4c929'

const AGENTS_INFO = [
  { id: '699fd43647668751fae4c929', name: 'Query Orchestrator Manager', purpose: 'Routes queries and aggregates results' },
  { id: '699fd41a1b9c208ae66312f6', name: 'Snowflake Data Agent', purpose: 'Generates and executes SQL queries' },
  { id: '699fd41a59ac0da4094a9f84', name: 'Data Analysis Agent', purpose: 'Analyzes data and identifies trends' },
]

const STARTER_QUESTIONS = [
  'Top 10 customers by revenue',
  'Monthly sales trends',
  'Revenue breakdown by region',
  'Customer retention rate analysis',
  'Year-over-year growth comparison',
]

const LOADING_MESSAGES = [
  'Querying Snowflake...',
  'Analyzing results...',
  'Composing answer...',
]

const SAMPLE_RESPONSE: ParsedAgentResponse = {
  answer: 'Revenue grew **23% year-over-year**, driven primarily by the Enterprise segment which accounted for 62% of total growth. Total revenue increased from $4.2M to $5.17M.\n\n### Key Highlights\n- Enterprise segment contributed $600K of the $970K increase\n- Customer acquisition cost decreased 12%\n- Retention improved to 94%',
  sql_query: 'SELECT\n  segment_name,\n  SUM(revenue) AS total_revenue,\n  COUNT(DISTINCT customer_id) AS customer_count,\n  ROUND(AVG(revenue), 2) AS avg_revenue\nFROM sales.revenue_summary\nWHERE fiscal_year IN (2024, 2025)\nGROUP BY segment_name\nORDER BY total_revenue DESC;',
  query_description: 'Retrieves revenue summary by segment for the last two fiscal years, including total revenue, customer count, and average revenue per customer.',
  columns: ['Segment', 'Total Revenue', 'Customer Count', 'Avg Revenue'],
  data: [
    { values: ['Enterprise', '$3,200,000', '45', '$71,111'] },
    { values: ['Mid-Market', '$1,250,000', '120', '$10,417'] },
    { values: ['SMB', '$520,000', '340', '$1,529'] },
    { values: ['Startup', '$200,000', '95', '$2,105'] },
  ],
  key_findings: [
    'Total revenue increased from $4.2M to $5.17M (23% YoY growth)',
    'Enterprise segment contributed $600K of the $970K increase',
    'Customer acquisition cost decreased 12% while retention improved to 94%',
    'Mid-Market segment showed strongest customer count growth at 35%',
  ],
  trends: [
    'Steady upward trajectory in Enterprise segment over last 4 quarters',
    'SMB segment showing signs of plateau with flat growth in Q3-Q4',
    'Mid-Market segment accelerating with 35% customer growth',
  ],
  recommendations: [
    'Increase investment in Enterprise sales team given strong growth trajectory',
    'Investigate SMB plateau for root cause analysis and consider pricing refresh',
    'Expand Mid-Market onboarding capacity to capture growing demand',
  ],
  agents_used: [
    'Snowflake Data Agent: Generated and executed SQL query against revenue_summary table',
    'Data Analysis Agent: Performed trend analysis and generated business insights',
  ],
  reasoning: 'The query required both data retrieval from Snowflake and analytical interpretation. The Snowflake Data Agent was dispatched first to generate the SQL and fetch raw data. The results were then passed to the Data Analysis Agent for trend identification, anomaly detection, and business recommendation generation. Both results were aggregated into this unified response.',
  confidence: 'high',
  follow_up_suggestions: [
    'Show quarterly revenue trend for Enterprise segment',
    'Compare customer acquisition costs by segment',
    'What is the churn rate for SMB customers?',
    'Forecast next quarter revenue by segment',
  ],
}

// ─── Types ─────────────────────────────────────────────────────────────────
interface ParsedAgentResponse {
  answer: string
  sql_query: string
  query_description: string
  columns: string[]
  data: { values: string[] }[]
  key_findings: string[]
  trends: string[]
  recommendations: string[]
  agents_used: string[]
  reasoning: string
  confidence: string
  follow_up_suggestions: string[]
}

interface Message {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: string
  agentResponse?: ParsedAgentResponse | null
  isLoading?: boolean
  error?: string
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  createdAt: string
  updatedAt: string
  sessionId: string
}

// ─── Markdown Renderer ────────────────────────────────────────────────────
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-foreground">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1 text-foreground">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2 text-foreground">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm text-muted-foreground">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm text-muted-foreground">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm text-muted-foreground leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ─── Error Boundary ───────────────────────────────────────────────────────
class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Data Table Component ─────────────────────────────────────────────────
function DataTableCard({
  columns,
  data,
  queryDescription,
}: {
  columns: string[]
  data: { values: string[] }[]
  queryDescription: string
}) {
  const [copied, setCopied] = useState(false)

  const handleDownloadCSV = useCallback(() => {
    const safeColumns = Array.isArray(columns) ? columns : []
    const safeData = Array.isArray(data) ? data : []
    const csvRows: string[] = []
    if (safeColumns.length > 0) {
      csvRows.push(safeColumns.map((c) => `"${c}"`).join(','))
    }
    for (const row of safeData) {
      const vals = Array.isArray(row?.values) ? row.values : []
      csvRows.push(vals.map((v) => `"${v ?? ''}"`).join(','))
    }
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'query_results.csv'
    a.click()
    URL.revokeObjectURL(url)
  }, [columns, data])

  const handleCopyCSV = useCallback(() => {
    const safeColumns = Array.isArray(columns) ? columns : []
    const safeData = Array.isArray(data) ? data : []
    const csvRows: string[] = []
    if (safeColumns.length > 0) {
      csvRows.push(safeColumns.join('\t'))
    }
    for (const row of safeData) {
      const vals = Array.isArray(row?.values) ? row.values : []
      csvRows.push(vals.join('\t'))
    }
    navigator.clipboard.writeText(csvRows.join('\n')).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [columns, data])

  const safeColumns = Array.isArray(columns) ? columns : []
  const safeData = Array.isArray(data) ? data : []

  if (safeColumns.length === 0 && safeData.length === 0) return null

  return (
    <Card className="border-border bg-secondary/50 mt-3">
      <CardHeader className="py-2.5 px-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TbDatabase className="h-4 w-4 text-[hsl(213,32%,52%)]" />
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {queryDescription || 'Query Results'}
            </CardTitle>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-border text-muted-foreground">
              {safeData.length} row{safeData.length !== 1 ? 's' : ''}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground" onClick={handleCopyCSV}>
                    {copied ? <TbCheck className="h-3.5 w-3.5" /> : <TbCopy className="h-3.5 w-3.5" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent><p className="text-xs">Copy as TSV</p></TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground" onClick={handleDownloadCSV}>
                    <TbDownload className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent><p className="text-xs">Download CSV</p></TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                {safeColumns.map((col, i) => (
                  <TableHead key={i} className="text-xs font-semibold text-muted-foreground whitespace-nowrap h-9 px-3">
                    {col}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {safeData.map((row, rowIdx) => {
                const vals = Array.isArray(row?.values) ? row.values : []
                return (
                  <TableRow key={rowIdx} className="border-border hover:bg-muted/30">
                    {vals.map((val, colIdx) => (
                      <TableCell key={colIdx} className="text-xs py-2 px-3 whitespace-nowrap text-foreground">
                        {val ?? ''}
                      </TableCell>
                    ))}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── SQL Code Block ───────────────────────────────────────────────────────
function SQLCodeBlock({ sql }: { sql: string }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  if (!sql) return null

  const handleCopy = () => {
    navigator.clipboard.writeText(sql).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="mt-3">
      <CollapsibleTrigger asChild>
        <button className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <TbCode className="h-3.5 w-3.5" />
          <span className="font-medium">View SQL</span>
          {open ? <HiOutlineChevronUp className="h-3 w-3" /> : <HiOutlineChevronDown className="h-3 w-3" />}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="mt-2 rounded-md bg-secondary border border-border overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-border">
            <div className="flex items-center gap-1.5">
              <TbSql className="h-3.5 w-3.5 text-[hsl(213,32%,52%)]" />
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">SQL</span>
            </div>
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground" onClick={handleCopy}>
              {copied ? <TbCheck className="h-3 w-3" /> : <TbCopy className="h-3 w-3" />}
            </Button>
          </div>
          <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed text-foreground">
            <code>{sql}</code>
          </pre>
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

// ─── Reasoning Panel ──────────────────────────────────────────────────────
function ReasoningPanel({
  reasoning,
  agentsUsed,
}: {
  reasoning: string
  agentsUsed: string[]
}) {
  const [open, setOpen] = useState(false)
  const safeAgentsUsed = Array.isArray(agentsUsed) ? agentsUsed : []

  if (!reasoning && safeAgentsUsed.length === 0) return null

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="mt-3">
      <CollapsibleTrigger asChild>
        <button className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <TbBrain className="h-3.5 w-3.5" />
          <span className="font-medium">Orchestration Reasoning</span>
          {open ? <HiOutlineChevronUp className="h-3 w-3" /> : <HiOutlineChevronDown className="h-3 w-3" />}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Card className="mt-2 border-border bg-secondary/50">
          <CardContent className="p-3 space-y-3">
            {safeAgentsUsed.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <TbCircleDot className="h-3.5 w-3.5 text-[hsl(213,32%,52%)]" />
                  <span className="text-xs font-semibold text-foreground">Agents Used</span>
                </div>
                <div className="space-y-1.5">
                  {safeAgentsUsed.map((agent, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <VscRobot className="h-3.5 w-3.5 mt-0.5 text-[hsl(213,32%,52%)] flex-shrink-0" />
                      <span>{agent}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {reasoning && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <TbBrain className="h-3.5 w-3.5 text-[hsl(213,32%,52%)]" />
                  <span className="text-xs font-semibold text-foreground">Reasoning</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{reasoning}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </CollapsibleContent>
    </Collapsible>
  )
}

// ─── Insights Section ─────────────────────────────────────────────────────
function InsightsSection({
  keyFindings,
  trends,
  recommendations,
}: {
  keyFindings: string[]
  trends: string[]
  recommendations: string[]
}) {
  const safeFindings = Array.isArray(keyFindings) ? keyFindings : []
  const safeTrends = Array.isArray(trends) ? trends : []
  const safeRecommendations = Array.isArray(recommendations) ? recommendations : []

  if (safeFindings.length === 0 && safeTrends.length === 0 && safeRecommendations.length === 0) return null

  return (
    <div className="mt-3 grid grid-cols-1 gap-2">
      {safeFindings.length > 0 && (
        <Card className="border-border bg-secondary/50">
          <CardContent className="p-3">
            <div className="flex items-center gap-1.5 mb-2">
              <TbBulb className="h-3.5 w-3.5 text-[hsl(193,43%,65%)]" />
              <span className="text-xs font-semibold text-foreground">Key Findings</span>
            </div>
            <ul className="space-y-1.5">
              {safeFindings.map((finding, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="mt-1.5 h-1 w-1 rounded-full bg-[hsl(193,43%,65%)] flex-shrink-0" />
                  <span>{finding}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {safeTrends.length > 0 && (
        <Card className="border-border bg-secondary/50">
          <CardContent className="p-3">
            <div className="flex items-center gap-1.5 mb-2">
              <TbTrendingUp className="h-3.5 w-3.5 text-[hsl(92,28%,60%)]" />
              <span className="text-xs font-semibold text-foreground">Trends</span>
            </div>
            <ul className="space-y-1.5">
              {safeTrends.map((trend, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="mt-1.5 h-1 w-1 rounded-full bg-[hsl(92,28%,60%)] flex-shrink-0" />
                  <span>{trend}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {safeRecommendations.length > 0 && (
        <Card className="border-border bg-secondary/50">
          <CardContent className="p-3">
            <div className="flex items-center gap-1.5 mb-2">
              <TbTargetArrow className="h-3.5 w-3.5 text-[hsl(311,20%,60%)]" />
              <span className="text-xs font-semibold text-foreground">Recommendations</span>
            </div>
            <ul className="space-y-1.5">
              {safeRecommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="mt-1.5 h-1 w-1 rounded-full bg-[hsl(311,20%,60%)] flex-shrink-0" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ─── Agent Response Bubble ────────────────────────────────────────────────
function AgentResponseBubble({
  response,
  onFollowUp,
}: {
  response: ParsedAgentResponse
  onFollowUp: (question: string) => void
}) {
  const safeFollowUps = Array.isArray(response?.follow_up_suggestions) ? response.follow_up_suggestions : []

  return (
    <div className="space-y-0">
      {/* Confidence Badge */}
      {response?.confidence && (
        <div className="mb-2">
          <Badge
            variant="outline"
            className={cn(
              'text-[10px] px-2 py-0.5 border',
              response.confidence === 'high'
                ? 'border-[hsl(92,28%,60%)] text-[hsl(92,28%,60%)]'
                : response.confidence === 'medium'
                ? 'border-[hsl(40,60%,60%)] text-[hsl(40,60%,60%)]'
                : 'border-destructive text-destructive'
            )}
          >
            {response.confidence} confidence
          </Badge>
        </div>
      )}

      {/* Narrative Answer */}
      {response?.answer && renderMarkdown(response.answer)}

      {/* Data Table */}
      <DataTableCard
        columns={response?.columns ?? []}
        data={response?.data ?? []}
        queryDescription={response?.query_description ?? ''}
      />

      {/* Insights */}
      <InsightsSection
        keyFindings={response?.key_findings ?? []}
        trends={response?.trends ?? []}
        recommendations={response?.recommendations ?? []}
      />

      {/* SQL Code Block */}
      <SQLCodeBlock sql={response?.sql_query ?? ''} />

      {/* Reasoning Panel */}
      <ReasoningPanel
        reasoning={response?.reasoning ?? ''}
        agentsUsed={response?.agents_used ?? []}
      />

      {/* Follow-up Suggestions */}
      {safeFollowUps.length > 0 && (
        <div className="mt-4 pt-3 border-t border-border">
          <div className="flex items-center gap-1.5 mb-2">
            <TbSparkles className="h-3.5 w-3.5 text-[hsl(213,32%,52%)]" />
            <span className="text-xs font-medium text-muted-foreground">Suggested follow-ups</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {safeFollowUps.map((suggestion, i) => (
              <button
                key={i}
                onClick={() => onFollowUp(suggestion)}
                className="text-xs px-2.5 py-1 rounded-md bg-muted text-muted-foreground hover:bg-[hsl(213,32%,52%)] hover:text-[hsl(219,28%,95%)] transition-colors border border-border"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Loading Skeleton ─────────────────────────────────────────────────────
function LoadingSkeleton({ statusIndex }: { statusIndex: number }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 mb-3">
        <div className="h-2 w-2 rounded-full bg-[hsl(213,32%,52%)] animate-pulse" />
        <span className="text-xs text-[hsl(213,32%,52%)] font-medium animate-pulse">
          {LOADING_MESSAGES[statusIndex % LOADING_MESSAGES.length]}
        </span>
      </div>
      <Skeleton className="h-4 w-full bg-muted" />
      <Skeleton className="h-4 w-4/5 bg-muted" />
      <Skeleton className="h-4 w-3/5 bg-muted" />
      <div className="mt-4 space-y-2">
        <Skeleton className="h-20 w-full rounded-md bg-muted" />
      </div>
      <div className="flex gap-2 mt-3">
        <Skeleton className="h-6 w-24 rounded-md bg-muted" />
        <Skeleton className="h-6 w-32 rounded-md bg-muted" />
      </div>
    </div>
  )
}

// ─── Error Card ───────────────────────────────────────────────────────────
function ErrorCard({
  error,
  onRetry,
}: {
  error: string
  onRetry: () => void
}) {
  return (
    <Card className="border-destructive/50 bg-destructive/5">
      <CardContent className="p-3">
        <div className="flex items-start gap-2">
          <TbAlertTriangle className="h-4 w-4 text-destructive mt-0.5 flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <p className="text-sm font-medium text-destructive">Something went wrong</p>
            <p className="text-xs text-muted-foreground">{error}</p>
            <p className="text-xs text-muted-foreground">Try rephrasing your question or try again.</p>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs mt-1 border-destructive/30 text-destructive hover:bg-destructive/10"
              onClick={onRetry}
            >
              <TbRefresh className="h-3 w-3 mr-1.5" />
              Retry
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Main Page Component ──────────────────────────────────────────────────
export default function Page() {
  // User ID - stable across session
  const userIdRef = useRef(generateUUID())

  // Initialize conversation state
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvoId, setActiveConvoId] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [loadingStatusIndex, setLoadingStatusIndex] = useState(0)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [retryMessage, setRetryMessage] = useState<string | null>(null)
  const [initialized, setInitialized] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const loadingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Initialize on mount (avoid hydration mismatch with generateUUID)
  useEffect(() => {
    if (!initialized) {
      const initialConvo: Conversation = {
        id: generateUUID(),
        title: 'New Conversation',
        messages: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sessionId: generateUUID(),
      }
      setConversations([initialConvo])
      setActiveConvoId(initialConvo.id)
      setInitialized(true)
    }
  }, [initialized])

  // Current conversation
  const activeConvo = conversations.find((c) => c.id === activeConvoId)
  const messages = activeConvo?.messages ?? []

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, isLoading])

  // Loading status cycling
  useEffect(() => {
    if (isLoading) {
      setLoadingStatusIndex(0)
      loadingIntervalRef.current = setInterval(() => {
        setLoadingStatusIndex((prev) => (prev + 1) % LOADING_MESSAGES.length)
      }, 3000)
    } else {
      if (loadingIntervalRef.current) {
        clearInterval(loadingIntervalRef.current)
        loadingIntervalRef.current = null
      }
    }
    return () => {
      if (loadingIntervalRef.current) {
        clearInterval(loadingIntervalRef.current)
      }
    }
  }, [isLoading])

  // Create new conversation
  const createNewConversation = useCallback(() => {
    const newConvo: Conversation = {
      id: generateUUID(),
      title: 'New Conversation',
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sessionId: generateUUID(),
    }
    setConversations((prev) => [newConvo, ...prev])
    setActiveConvoId(newConvo.id)
    setInputValue('')
    setSampleDataOn(false)
  }, [])

  // Delete conversation
  const deleteConversation = useCallback(
    (convoId: string) => {
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== convoId)
        if (filtered.length === 0) {
          const newConvo: Conversation = {
            id: generateUUID(),
            title: 'New Conversation',
            messages: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            sessionId: generateUUID(),
          }
          setActiveConvoId(newConvo.id)
          return [newConvo]
        }
        if (convoId === activeConvoId) {
          setActiveConvoId(filtered[0].id)
        }
        return filtered
      })
    },
    [activeConvoId]
  )

  // Send message
  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim() || isLoading) return

      const userMsg: Message = {
        id: generateUUID(),
        role: 'user',
        content: content.trim(),
        timestamp: new Date().toISOString(),
      }

      const agentMsgId = generateUUID()
      const agentMsg: Message = {
        id: agentMsgId,
        role: 'agent',
        content: '',
        timestamp: new Date().toISOString(),
        isLoading: true,
      }

      // Capture sessionId before state update
      const currentSessionId = activeConvo?.sessionId ?? generateUUID()

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== activeConvoId) return c
          const updatedMessages = [...c.messages, userMsg, agentMsg]
          const title = c.messages.length === 0 ? content.trim().slice(0, 50) : c.title
          return {
            ...c,
            messages: updatedMessages,
            title,
            updatedAt: new Date().toISOString(),
          }
        })
      )

      setInputValue('')
      setIsLoading(true)
      setActiveAgentId(MANAGER_AGENT_ID)
      setRetryMessage(null)

      try {
        const result = await callAIAgent(content.trim(), MANAGER_AGENT_ID, {
          user_id: userIdRef.current,
          session_id: currentSessionId,
        })

        if (result.success) {
          const agentData = result?.response?.result
          const parsed: ParsedAgentResponse = {
            answer: agentData?.answer ?? '',
            sql_query: agentData?.sql_query ?? '',
            query_description: agentData?.query_description ?? '',
            columns: Array.isArray(agentData?.columns) ? agentData.columns : [],
            data: Array.isArray(agentData?.data) ? agentData.data : [],
            key_findings: Array.isArray(agentData?.key_findings) ? agentData.key_findings : [],
            trends: Array.isArray(agentData?.trends) ? agentData.trends : [],
            recommendations: Array.isArray(agentData?.recommendations) ? agentData.recommendations : [],
            agents_used: Array.isArray(agentData?.agents_used) ? agentData.agents_used : [],
            reasoning: agentData?.reasoning ?? '',
            confidence: agentData?.confidence ?? '',
            follow_up_suggestions: Array.isArray(agentData?.follow_up_suggestions) ? agentData.follow_up_suggestions : [],
          }

          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== activeConvoId) return c
              return {
                ...c,
                messages: c.messages.map((m) => {
                  if (m.id !== agentMsgId) return m
                  return {
                    ...m,
                    isLoading: false,
                    content: parsed.answer,
                    agentResponse: parsed,
                  }
                }),
                updatedAt: new Date().toISOString(),
              }
            })
          )
        } else {
          const errorText = result?.error ?? result?.response?.message ?? 'Unknown error occurred'
          setRetryMessage(content.trim())
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== activeConvoId) return c
              return {
                ...c,
                messages: c.messages.map((m) => {
                  if (m.id !== agentMsgId) return m
                  return {
                    ...m,
                    isLoading: false,
                    error: errorText,
                  }
                }),
                updatedAt: new Date().toISOString(),
              }
            })
          )
        }
      } catch (err) {
        const errorText = err instanceof Error ? err.message : 'Network error'
        setRetryMessage(content.trim())
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== activeConvoId) return c
            return {
              ...c,
              messages: c.messages.map((m) => {
                if (m.id !== agentMsgId) return m
                return {
                  ...m,
                  isLoading: false,
                  error: errorText,
                }
              }),
              updatedAt: new Date().toISOString(),
            }
          })
        )
      } finally {
        setIsLoading(false)
        setActiveAgentId(null)
      }
    },
    [activeConvoId, isLoading, activeConvo]
  )

  // Handle retry
  const handleRetry = useCallback(() => {
    if (retryMessage) {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== activeConvoId) return c
          return {
            ...c,
            messages: c.messages.slice(0, -2),
          }
        })
      )
      const msg = retryMessage
      setRetryMessage(null)
      setTimeout(() => sendMessage(msg), 100)
    }
  }, [retryMessage, activeConvoId, sendMessage])

  // Handle follow-up
  const handleFollowUp = useCallback(
    (question: string) => {
      sendMessage(question)
    },
    [sendMessage]
  )

  // Handle keyboard submit
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        sendMessage(inputValue)
      }
    },
    [inputValue, sendMessage]
  )

  // Format timestamp
  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso)
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch {
      return ''
    }
  }

  // Sample messages for the toggle
  const sampleMessages: Message[] = [
    {
      id: 'sample-user-1',
      role: 'user',
      content: 'Show me the revenue breakdown by segment for the last two fiscal years',
      timestamp: new Date().toISOString(),
    },
    {
      id: 'sample-agent-1',
      role: 'agent',
      content: SAMPLE_RESPONSE.answer,
      timestamp: new Date().toISOString(),
      agentResponse: SAMPLE_RESPONSE,
    },
  ]

  const displayMessages = sampleDataOn && messages.length === 0 ? sampleMessages : messages

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 border-2 border-muted-foreground/30 border-t-muted-foreground rounded-full animate-spin" />
          <span className="text-sm text-muted-foreground">Loading...</span>
        </div>
      </div>
    )
  }

  return (
    <PageErrorBoundary>
      <TooltipProvider>
        <div className="min-h-screen h-screen flex bg-background text-foreground overflow-hidden">
          {/* ─── Sidebar ────────────────────────────────────────────── */}
          <div
            className={cn(
              'flex-shrink-0 border-r border-border flex flex-col transition-all duration-300 overflow-hidden',
              sidebarOpen ? 'w-64' : 'w-0'
            )}
            style={{ backgroundColor: 'hsl(220, 16%, 14%)' }}
          >
            {sidebarOpen && (
              <>
                {/* Sidebar Header */}
                <div className="p-3 border-b border-border flex-shrink-0">
                  <Button
                    variant="outline"
                    className="w-full justify-start gap-2 text-sm h-9 bg-transparent border-border text-foreground hover:bg-muted"
                    onClick={createNewConversation}
                  >
                    <HiOutlinePlusCircle className="h-4 w-4" />
                    New Chat
                  </Button>
                </div>

                {/* Conversation List */}
                <ScrollArea className="flex-1">
                  <div className="p-2 space-y-0.5">
                    {conversations.map((convo) => (
                      <div key={convo.id} className="group relative">
                        <button
                          className={cn(
                            'w-full text-left px-3 py-2 rounded-md text-sm transition-colors pr-8',
                            convo.id === activeConvoId
                              ? 'bg-muted text-foreground'
                              : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                          )}
                          onClick={() => {
                            setActiveConvoId(convo.id)
                            setSampleDataOn(false)
                          }}
                        >
                          <div className="flex items-center gap-2">
                            <HiOutlineChatBubbleLeftRight className="h-3.5 w-3.5 flex-shrink-0" />
                            <span className="truncate text-xs">{convo.title}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[10px] text-muted-foreground">
                              {formatTime(convo.updatedAt)}
                            </span>
                            {convo.messages.length > 0 && (
                              <Badge variant="outline" className="text-[9px] px-1 py-0 h-3.5 border-border text-muted-foreground">
                                {convo.messages.length}
                              </Badge>
                            )}
                          </div>
                        </button>
                        <button
                          className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteConversation(convo.id)
                          }}
                        >
                          <TbTrash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </ScrollArea>

                {/* Agent Info Panel */}
                <div className="border-t border-border p-3 flex-shrink-0">
                  <div className="flex items-center gap-1.5 mb-2">
                    <TbListDetails className="h-3.5 w-3.5 text-[hsl(213,32%,52%)]" />
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Agents</span>
                  </div>
                  <div className="space-y-1.5">
                    {AGENTS_INFO.map((agent) => (
                      <div key={agent.id} className="flex items-start gap-2">
                        <div
                          className={cn(
                            'mt-1 h-1.5 w-1.5 rounded-full flex-shrink-0',
                            activeAgentId === agent.id ? 'bg-[hsl(92,28%,60%)] animate-pulse' : 'bg-muted-foreground/40'
                          )}
                        />
                        <div className="min-w-0">
                          <p className="text-[10px] font-medium text-foreground leading-tight truncate">{agent.name}</p>
                          <p className="text-[9px] text-muted-foreground leading-tight">{agent.purpose}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* ─── Main Content ───────────────────────────────────────── */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Header */}
            <div className="flex-shrink-0 h-12 border-b border-border flex items-center justify-between px-4 bg-card">
              <div className="flex items-center gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                >
                  {sidebarOpen ? <TbChevronLeft className="h-4 w-4" /> : <TbChevronRight className="h-4 w-4" />}
                </Button>
                <div className="flex items-center gap-2">
                  <TbDatabase className="h-4 w-4 text-[hsl(213,32%,52%)]" />
                  <h1 className="text-sm font-semibold text-foreground">Data Orchestration</h1>
                </div>
                {activeConvo && activeConvo.messages.length > 0 && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-border text-muted-foreground">
                    {activeConvo.messages.filter((m) => m.role === 'user').length} queries
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Sample Data</span>
                <Switch
                  checked={sampleDataOn}
                  onCheckedChange={setSampleDataOn}
                />
              </div>
            </div>

            {/* Messages Area */}
            <ScrollArea className="flex-1">
              <div className="max-w-3xl mx-auto px-4 py-6">
                {displayMessages.length === 0 ? (
                  /* ─── Empty State ──────────────────────────────────── */
                  <div className="flex flex-col items-center justify-center min-h-[60vh]">
                    <div className="flex items-center justify-center h-14 w-14 rounded-xl bg-muted mb-4">
                      <TbDatabase className="h-7 w-7 text-[hsl(213,32%,52%)]" />
                    </div>
                    <h2 className="text-lg font-semibold text-foreground mb-1">Multi-Agent Data Orchestration</h2>
                    <p className="text-sm text-muted-foreground mb-6 text-center max-w-md">
                      Ask questions about your data in natural language. The orchestrator routes your query
                      to specialized agents for SQL generation, execution, and analysis.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                      {STARTER_QUESTIONS.map((q, i) => (
                        <button
                          key={i}
                          onClick={() => sendMessage(q)}
                          className="text-xs px-3 py-1.5 rounded-md bg-muted text-muted-foreground hover:bg-[hsl(213,32%,52%)] hover:text-[hsl(219,28%,95%)] transition-colors border border-border"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  /* ─── Message Stream ───────────────────────────────── */
                  <div className="space-y-5">
                    {displayMessages.map((msg) => (
                      <div key={msg.id}>
                        {msg.role === 'user' ? (
                          /* User Message */
                          <div className="flex justify-end">
                            <div className="max-w-[80%]">
                              <div className="rounded-xl rounded-br-sm px-4 py-2.5" style={{ backgroundColor: 'hsl(213, 32%, 52%)', color: 'hsl(219, 28%, 95%)' }}>
                                <p className="text-sm">{msg.content}</p>
                              </div>
                              <p className="text-[10px] text-muted-foreground mt-1 text-right">
                                {formatTime(msg.timestamp)}
                              </p>
                            </div>
                          </div>
                        ) : (
                          /* Agent Message */
                          <div className="flex gap-3">
                            <div className="flex-shrink-0 mt-1 h-7 w-7 rounded-lg bg-muted flex items-center justify-center">
                              <VscRobot className="h-4 w-4 text-[hsl(213,32%,52%)]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="bg-card border border-border rounded-xl rounded-tl-sm px-4 py-3">
                                {msg.isLoading ? (
                                  <LoadingSkeleton statusIndex={loadingStatusIndex} />
                                ) : msg.error ? (
                                  <ErrorCard error={msg.error} onRetry={handleRetry} />
                                ) : msg.agentResponse ? (
                                  <AgentResponseBubble
                                    response={msg.agentResponse}
                                    onFollowUp={handleFollowUp}
                                  />
                                ) : (
                                  renderMarkdown(msg.content ?? '')
                                )}
                              </div>
                              <p className="text-[10px] text-muted-foreground mt-1">
                                {formatTime(msg.timestamp)}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* ─── Input Bar ────────────────────────────────────────── */}
            <div className="flex-shrink-0 border-t border-border bg-card px-4 py-3">
              <div className="max-w-3xl mx-auto">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Textarea
                      ref={textareaRef}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Ask a question about your data..."
                      className="min-h-[42px] max-h-[120px] resize-none bg-secondary border-border text-foreground placeholder:text-muted-foreground text-sm pr-4 py-2.5 rounded-lg"
                      rows={1}
                      disabled={isLoading}
                    />
                  </div>
                  <Button
                    onClick={() => sendMessage(inputValue)}
                    disabled={isLoading || !inputValue.trim()}
                    className="h-[42px] px-4 rounded-lg text-[hsl(219,28%,95%)]"
                    style={{ backgroundColor: 'hsl(213, 32%, 52%)' }}
                  >
                    {isLoading ? (
                      <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <TbSend className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
                  Queries are routed through the orchestration manager to specialized data and analysis agents.
                </p>
              </div>
            </div>
          </div>
        </div>
      </TooltipProvider>
    </PageErrorBoundary>
  )
}
