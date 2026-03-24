"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card"
import { Button } from "@/components/ui/Button"
import { CheckCircle2, AlertCircle, Clock } from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { toast } from "sonner"

export function MissingContextTab({ agentId }: { agentId: string }) {
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const fetchLogs = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('missing_context_logs')
        .select('*')
        .eq('agent_id', agentId)
        .eq('resolved', false)
        .order('created_at', { ascending: false })

      if (error) throw error
      setLogs(data || [])
    } catch (error) {
      console.error('Error fetching missing context logs:', error)
      toast.error('Failed to load missing context logs')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLogs()
  }, [agentId])

  const handleResolve = async (id: string) => {
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from('missing_context_logs')
        .update({ resolved: true })
        .eq('id', id)

      if (error) throw error
      
      toast.success('Marked as resolved')
      setLogs(logs.filter(log => log.id !== id))
    } catch (error) {
      console.error('Error resolving log:', error)
      toast.error('Failed to mark as resolved')
    }
  }

  return (
    <Card className="border-white/5 bg-white/5 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="text-xl flex items-center gap-2 text-rose-400">
          <AlertCircle className="w-5 h-5" />
          Missing Context Alerts
        </CardTitle>
        <CardDescription>
          These are questions your users asked that the AI couldn't answer due to missing information in the Knowledge Base. Add this information to your Knowledge Base to improve the AI's success rate.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-12 bg-white/5 rounded-lg border border-white/10">
            <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-4 opacity-50" />
            <h3 className="text-lg font-medium text-white mb-1">All Caught Up!</h3>
            <p className="text-sm text-gray-400">
              The AI hasn't reported any unanswered user queries recently.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {logs.map((log) => (
              <div key={log.id} className="p-4 bg-black/40 border border-white/10 rounded-xl flex flex-col sm:flex-row justify-between gap-4 group hover:bg-black/60 transition-colors">
                <div className="space-y-2 flex-1">
                  <div className="text-sm font-medium text-white break-words">
                    "{log.query}"
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-gray-500">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                  </div>
                </div>
                <div className="flex items-center shrink-0">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => handleResolve(log.id)}
                    className="border-green-500/20 hover:bg-green-500/10 text-green-400 hover:text-green-300 w-full sm:w-auto"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Mark Resolved
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
