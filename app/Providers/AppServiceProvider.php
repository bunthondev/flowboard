<?php

namespace App\Providers;

use App\Models\Document;
use App\Models\Task;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Foundation\DevCommands;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        $this->configureFlowboard();
    }

    /**
     * Whiteboard API: polymorphic attachment owners, room creation limit, and the local dev server.
     */
    protected function configureFlowboard(): void
    {
        Relation::enforceMorphMap([
            'document' => Document::class,
            'task' => Task::class,
        ]);

        RateLimiter::for('flowboard-room-create', fn (Request $request) => Limit::perHour(10)->by($request->ip()));

        // `composer dev`: serve with php/flowboard.ini (larger request bodies for boards with images, attachments)
        if ($this->app->runningInConsole() && class_exists(DevCommands::class)) {
            DevCommands::register('PHP_INI_SCAN_DIR=":'.base_path('php').'" php artisan serve', 'server');
        }
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
