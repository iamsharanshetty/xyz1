
import { Navbar } from "@/components/Navbar"
import { Features } from "@/components/marketing/Features"
import { CallToAction } from "@/components/marketing/CallToAction"
import { Hero } from "@/components/marketing/Hero"
// Re-using Hero might be too much, I'll create a simple page header.

export default function FeaturesPage() {
    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors selection:bg-blue-500/30">
            <Navbar />
            <main className="flex-1 pt-24">
                {/* Page Header */}
                <section className="py-20 text-center container mx-auto px-4">
                    <h1 className="text-4xl md:text-6xl font-bold text-slate-900 dark:text-white mb-6">
                        Powerful Features for <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-violet-600">
                            Modern Growth
                        </span>
                    </h1>
                    <p className="text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
                        Everything you need to turn your website into a 24/7 sales and support machine.
                    </p>
                </section>

                {/* Core Features Grid (Reused) */}
                <Features />

                {/* Deep Dive Sections */}
                <section className="py-24 bg-white dark:bg-slate-900">
                    <div className="container mx-auto px-4">
                        <div className="flex flex-col md:flex-row items-center gap-16">
                            <div className="flex-1">
                                <h3 className="text-2xl font-bold text-blue-600 mb-2">Smart Ingestion</h3>
                                <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white mb-6">
                                    We Read Your Website Like a Human
                                </h2>
                                <p className="text-lg text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                                    Forget manual data entry. Alenta AI crawls your existing pages, processes your PDFs, and understands your help center articles.
                                </p>
                                <ul className="space-y-4">
                                    {["Automatic crawling", "PDF & Doc support", "Real-time updates"].map((item) => (
                                        <li key={item} className="flex items-center gap-3">
                                            <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">✓</div>
                                            <span className="text-slate-700 dark:text-slate-300 font-medium">{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            <div className="flex-1 relative">
                                <div className="absolute inset-0 bg-blue-600/20 blur-3xl rounded-full opacity-20" />
                                <div className="relative bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-8 shadow-2xl">
                                    <div className="flex items-center gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                                        <div className="w-10 h-10 rounded-lg bg-green-500/20 text-green-500 flex items-center justify-center font-bold">PDF</div>
                                        <div>
                                            <div className="font-semibold dark:text-white">Product_Manual_v2.pdf</div>
                                            <div className="text-xs text-slate-500">Processed • 2.4MB</div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-lg bg-blue-500/20 text-blue-500 flex items-center justify-center font-bold">URL</div>
                                        <div>
                                            <div className="font-semibold dark:text-white">/pricing</div>
                                            <div className="text-xs text-slate-500">Scraped • 40ms ago</div>
                                        </div>
                                    </div>
                                </div>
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
