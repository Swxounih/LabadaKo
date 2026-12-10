import { Link } from 'react-router-dom';
import { Package, Truck, Sparkles, Clock, Shield, CreditCard, ArrowRight } from 'lucide-react';
import { Button } from '../components/ui';

/**
 * Landing Page - Public facing website
 */
export function Landing() {
  const services = [
    {
      key: 'wash_dry_fold',
      label: 'Wash, Dry & Fold',
      description: 'Complete laundry service - we wash, dry, and fold your clothes.',
      price: '₱60/kg',
      icon: Package,
    },
    {
      key: 'wash_dry',
      label: 'Wash & Dry',
      description: 'Washing and machine drying service.',
      price: '₱45/kg',
      icon: Truck,
    },
    {
      key: 'wash_only',
      label: 'Wash Only',
      description: 'Washing service only - you handle the drying.',
      price: '₱30/kg',
      icon: Sparkles,
    },
    {
      key: 'dry_clean',
      label: 'Dry Clean',
      description: 'Professional dry cleaning for delicate garments.',
      price: '₱120/kg',
      icon: Shield,
    },
    {
      key: 'ironing',
      label: 'Ironing Only',
      description: 'Professional ironing service for wrinkle-free clothes.',
      price: '₱40/kg',
      icon: Clock,
    },
  ];

  const features = [
    {
      icon: Clock,
      title: 'Fast Turnaround',
      description: 'Standard service in 24 hours. Rush service available for same-day pickup.',
    },
    {
      icon: Shield,
      title: 'Quality Guaranteed',
      description: 'We use premium detergents and handle every garment with care.',
    },
    {
      icon: CreditCard,
      title: 'Transparent Pricing',
      description: 'No hidden fees. Pay per kilogram with clear add-on pricing.',
    },
    {
      icon: Truck,
      title: 'Easy Tracking',
      description: 'Track your order status online with your claim stub number.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-sky-600 via-sky-700 to-sky-800 text-white py-20 lg:py-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h1 className="text-4xl lg:text-5xl font-bold leading-tight mb-6">
              Your Laundry, <span className="text-sky-200">Done Right</span>
            </h1>
            <p className="text-lg lg:text-xl text-sky-100 mb-8 leading-relaxed">
              Professional laundry services with transparent pricing, fast turnaround,
              and easy online tracking. Drop off today, wear tomorrow.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link to="/track">
                <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                  Track My Order
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </Link>
              <Button variant="outline" size="lg" className="w-full sm:w-auto border-white text-white hover:bg-white/10">
                View Services
              </Button>
            </div>
          </div>
        </div>

        {/* Decorative elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-white/10 rounded-full blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-white/10 rounded-full blur-3xl" />
        </div>
      </section>

      {/* Services Section */}
      <section className="py-16 lg:py-24 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 dark:text-white mb-4">
              Our Services
            </h2>
            <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
              Choose the service that fits your needs. All prices are per kilogram with a 3kg minimum.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((service) => (
              <Link key={service.key} to="/track" className="group">
                <Card className="h-full hover:shadow-lg transition-shadow duration-300 group-hover:border-sky-300 dark:group-hover:border-sky-700">
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-12 h-12 bg-sky-100 dark:bg-sky-900/30 rounded-xl flex items-center justify-center group-hover:bg-sky-200 dark:group-hover:bg-sky-900/50 transition-colors">
                      <service.icon className="w-6 h-6 text-sky-600 dark:text-sky-400" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {service.label}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{service.description}</p>
                      <div className="mt-3 flex items-center gap-2">
                        <span className="font-bold text-sky-600 dark:text-sky-400">{service.price}</span>
                        <span className="text-sm text-slate-500 dark:text-slate-500">/kg</span>
                      </div>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {/* Add-ons info */}
          <div className="mt-12 p-6 bg-sky-50 dark:bg-sky-900/20 rounded-xl border border-sky-200 dark:border-sky-800">
            <h3 className="text-lg font-semibold text-sky-800 dark:text-sky-200 mb-3">Available Add-ons</h3>
            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium">Fabric Conditioner</span>
                <span className="text-sky-600 dark:text-sky-400 font-bold">+₱15</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium">Stain Treatment</span>
                <span className="text-sky-600 dark:text-sky-400 font-bold">+₱25</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium">Extra Detergent</span>
                <span className="text-sky-600 dark:text-sky-400 font-bold">+₱10</span>
              </div>
            </div>
            <p className="text-xs text-sky-600 dark:text-sky-400 mt-3">
              * Rush service available for +25% (same-day pickup). Minimum 3kg per load.
            </p>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 lg:py-24 bg-slate-50 dark:bg-slate-800/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 dark:text-white mb-4">
              Why Choose LabadaKo?
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => (
              <Card key={feature.title} className="text-center">
                <div className="w-12 h-12 mx-auto mb-4 bg-sky-100 dark:bg-sky-900/30 rounded-xl flex items-center justify-center">
                  <feature.icon className="w-6 h-6 text-sky-600 dark:text-sky-400" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
                  {feature.title}
                </h3>
                <p className="text-slate-600 dark:text-slate-400">
                  {feature.description}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 lg:py-24 bg-sky-700 text-white">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl lg:text-4xl font-bold mb-4">
            Ready to Get Started?
          </h2>
          <p className="text-lg text-sky-100 mb-8">
            Drop off your laundry at our shop or track your existing order online.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/track">
              <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                Track My Order
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
            <Button variant="outline" size="lg" className="w-full sm:w-auto border-white hover:bg-white/10">
              Find Our Location
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-8">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Package className="w-6 h-6 text-sky-400" />
            <span className="font-bold text-white text-lg">LabadaKo</span>
          </div>
          <p className="text-sm">
            Professional laundry services with care. &copy; {new Date().getFullYear()} LabadaKo. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default Landing;