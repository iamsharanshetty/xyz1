
import { Navbar } from "@/components/Navbar"
import { CallToAction } from "@/components/marketing/CallToAction"
import { Target, Users, Zap, Shield } from "lucide-react"

export default function AboutPage() {
    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors selection:bg-blue-500/30">
            <Navbar />
            <main className="flex-1 pt-24">
                {/* Page Header */}
                <section className="py-20 text-center container mx-auto px-4">
                    <h1 className="text-4xl md:text-6xl font-bold text-slate-900 dark:text-white mb-6">
                        Making the Web <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-violet-600">
                            Intelligent & Conversational
                        </span>
                    </h1>
                    <p className="text-xl text-slate-600 dark:text-slate-300 max-w-3xl mx-auto leading-relaxed">
                        We believe that websites should not just be static catalogs. They should be active participants in your business, capable of answering questions, solving problems, and closing deals.
                    </p>
                </section>

                {/* Story / Context */}
                <section className="py-16 bg-white dark:bg-slate-900/50">
                    <div className="container mx-auto px-4 max-w-4xl">
                        <div className="grid md:grid-cols-2 gap-12 items-center">
                            <div>
                                <h3 className="text-2xl font-bold mb-4 dark:text-white">The Problem</h3>
                                <p className="text-slate-600 dark:text-slate-400 mb-6">
                                    Traditional websites have a bounce rate of over 70%. Visitors land, get confused, and leave. Human support is expensive and slow. Chatbots of the past were dumb decision trees.
                                </p>
                            </div>
                            <div>
                                <h3 className="text-2xl font-bold mb-4 dark:text-white">Our Solution</h3>
                                <p className="text-slate-600 dark:text-slate-400 mb-6">
                                    Alenta AI builds autonomous AI agents that live on your site. They have "semantic awareness" of your entire business. They don't just search keywords; they reason, persuade, and assist like a top-tier employee.
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Values */}
                <section className="py-24">
                    <div className="container mx-auto px-4">
                        <h2 className="text-3xl font-bold text-center mb-16 dark:text-white">Our Core Values</h2>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                            {[
                                { icon: <Target className="w-8 h-8 text-blue-500" />, title: "Precision", desc: "We don't guess. Our AI is tuned for accuracy over generated fluff." },
                                { icon: <Zap className="w-8 h-8 text-amber-500" />, title: "Speed", desc: "Responses in under 100ms. Friction is the enemy of conversion." },
                                { icon: <Users className="w-8 h-8 text-emerald-500" />, title: "Humanity", desc: "Technology should feel natural, empathetic, and helpful." },
                                { icon: <Shield className="w-8 h-8 text-purple-500" />, title: "Privacy", desc: "Your data is yours. We treat security as a feature, not an afterthought." }
                            ].map((val, idx) => (
                                <div key={idx} className="bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all">
                                    <div className="mb-4">{val.icon}</div>
                                    <h3 className="text-xl font-bold mb-2 dark:text-white">{val.title}</h3>
                                    <p className="text-slate-500 text-sm">{val.desc}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Team Placeholder */}
                <section className="py-24 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                    <div className="container mx-auto px-4 text-center">
                        <h2 className="text-3xl font-bold mb-12 dark:text-white">Built by Builders</h2>
                        <div className="flex justify-center gap-8">
                            <div className="group">
                                <div className="w-32 h-32 rounded-full bg-slate-200 dark:bg-slate-800 mb-4 mx-auto overflow-hidden grayscale group-hover:grayscale-0 transition-all">
                                    {/* Placeholder Avatar */}
                                    <div className="w-full h-full bg-gradient-to-br from-slate-300 to-slate-400 dark:from-slate-700 dark:to-slate-800"></div>
                                </div>
                                <h3 className="font-bold dark:text-white">Arjun H.</h3>
                                <p className="text-sm text-slate-500">Founder & Engineer</p>
                            </div>
                        </div>
                    </div>
                </section>

                <CallToAction />
            </main>

            <footer className="bg-slate-50 dark:bg-slate-950 py-12 border-t border-slate-200 dark:border-slate-800">
                <div className="container mx-auto px-4 text-center text-slate-500 dark:text-slate-400">
                    <p>© {new Date().getFullYear()} Alenta AI. All rights reserved.</p>
                </div>
            </footer>
        </div>
    )
}
